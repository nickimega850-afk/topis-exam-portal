
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const crypto = require("crypto");
const { Readable } = require("stream");

admin.initializeApp();

const db = admin.firestore();
const REGION = "europe-west1";

const SA = defineSecret("DRIVE_SERVICE_ACCOUNT_JSON");
const FOLDER = defineSecret("DRIVE_BACKUP_FOLDER_ID");
const KEY = defineSecret("BACKUP_ENCRYPTION_KEY");

const ALLOWED_CLASSES = [
  "Pry 4", "Pry 5", "Pry 6",
  "JSS1", "JSS2", "JSS3",
  "SSS1", "SSS2", "SSS3"
];

const ALLOWED_TERMS = [
  "First Term",
  "Second Term",
  "Third Term",
  "Mock Examination",
  "Other"
];

const COLLECTIONS = [
  "users",
  "admins",
  "students",
  "studentCredentials",
  "examinations",
  "examAttempts",
  "examSchedules",
  "schoolSettings",
  "backupLogs"
];

// ======================================================
// SHARED SECURITY HELPERS
// ======================================================

function matchesHash(value, salt, hex) {
  const calculated = crypto.scryptSync(value, salt, 64);
  const stored = Buffer.from(hex, "hex");

  return stored.length === calculated.length &&
    crypto.timingSafeEqual(calculated, stored);
}

async function requireActiveAdmin(uid) {
  const snap = await db.collection("admins").doc(uid).get();

  if (!snap.exists || snap.data().active !== true) {
    throw new HttpsError(
      "permission-denied",
      "Active administrator access required."
    );
  }
}

function validateQuestions(questions) {
  if (!Array.isArray(questions) || questions.length !== 60) {
    return false;
  }

  return questions.every((q) =>
    q &&
    q.type === "mcq" &&
    typeof q.question === "string" &&
    q.question.trim().length > 0 &&
    q.options &&
    ["A", "B", "C", "D"].every(
      (key) =>
        typeof q.options[key] === "string" &&
        q.options[key].trim().length > 0
    ) &&
    ["A", "B", "C", "D"].includes(q.correctAnswer)
  );
}

// ======================================================
// 1. ADMIN: SAVE EXAMINATION
// ======================================================

exports.saveExamination = onCall(
  { region: REGION },
  async (req) => {
    if (!req.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Administrator login required."
      );
    }

    await requireActiveAdmin(req.auth.uid);

    const {
      title,
      className,
      subject,
      term,
      academicYear,
      duration,
      instructions,
      questions,
      status,
      subjectCode
    } = req.data || {};

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof className !== "string" ||
      !ALLOWED_CLASSES.includes(className) ||
      typeof subject !== "string" ||
      !subject.trim() ||
      typeof subjectCode !== "string" ||
      subjectCode.trim().length < 4 ||
      subjectCode.trim().length > 40 ||
      !ALLOWED_TERMS.includes(term) ||
      typeof academicYear !== "string" ||
      !academicYear.trim() ||
      !Number.isFinite(Number(duration)) ||
      Number(duration) < 1 ||
      !["draft", "published"].includes(status)
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Please provide valid examination details."
      );
    }

    if (!validateQuestions(questions)) {
      throw new HttpsError(
        "invalid-argument",
        "All 60 questions must have four options and a correct answer."
      );
    }

    const salt = crypto.randomBytes(16).toString("hex");

    const codeHash = crypto.scryptSync(
      subjectCode.trim().toUpperCase(),
      salt,
      64
    ).toString("hex");

    const examRef = await db.collection("examinations").add({
      title: title.trim(),
      class: className,
      subject: subject.trim(),
      term,
      academicYear: academicYear.trim(),
      duration: Number(duration),
      instructions: String(instructions || "").trim(),
      questions,
      questionCount: questions.length,
      subjectCodeSalt: salt,
      subjectCodeHash: codeHash,
      status,
      uploadedBy: req.auth.uid,
      uploadedByEmail: req.auth.token.email || "",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    return {
      success: true,
      examId: examRef.id
    };
  }
);

// ======================================================
// 2. ADMIN: REGISTER STUDENT AND GENERATE PIN
// ======================================================

exports.registerStudent = onCall(
  { region: REGION },
  async (req) => {
    if (!req.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    await requireActiveAdmin(req.auth.uid);

    const {
      admissionNumber,
      studentName,
      className,
      feeStatus
    } = req.data || {};

    if (
      typeof admissionNumber !== "string" ||
      !admissionNumber.trim() ||
      admissionNumber.trim().length > 30 ||
      typeof studentName !== "string" ||
      !studentName.trim() ||
      studentName.trim().length > 100 ||
      !ALLOWED_CLASSES.includes(className) ||
      !["paid", "unpaid"].includes(feeStatus)
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Enter a valid admission number, name, class and fee status."
      );
    }

    const cleanAdmission = admissionNumber.trim();

    const normalizedAdmissionNumber =
      cleanAdmission.toUpperCase().replace(/\s+/g, "");

    const displayName = studentName.trim().replace(/\s+/g, " ");
    const normalizedName = displayName.toLowerCase();

    const pin = String(crypto.randomInt(100000, 1000000));
    const pinSalt = crypto.randomBytes(16).toString("hex");

    const pinHash = crypto.scryptSync(
      pin,
      pinSalt,
      64
    ).toString("hex");

    const studentRef = db.collection("students").doc();
    const credentialRef = db.collection("studentCredentials")
      .doc(studentRef.id);

    await db.runTransaction(async (tx) => {
      const existing = await tx.get(
        db.collection("students").where(
          "normalizedAdmissionNumber",
          "==",
          normalizedAdmissionNumber
        )
      );

      if (!existing.empty) {
        throw new HttpsError(
          "already-exists",
          "This admission number is already registered."
        );
      }

      tx.create(studentRef, {
        admissionNumber: cleanAdmission,
        normalizedAdmissionNumber,
        displayName,
        normalizedName,
        className,
        feeStatus,
        active: true,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: req.auth.uid
      });

      tx.create(credentialRef, {
        pinSalt,
        pinHash,
        updatedAt: FieldValue.serverTimestamp()
      });
    });

    return {
      success: true,
      studentId: studentRef.id,
      admissionNumber: cleanAdmission,
      displayName,
      className,
      feeStatus,
      pin
    };
  }
);

// ======================================================
// 3. ADMIN: RESET STUDENT PIN
// ======================================================

exports.resetStudentPin = onCall(
  { region: REGION },
  async (req) => {
    if (!req.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    await requireActiveAdmin(req.auth.uid);

    const studentId = req.data?.studentId;

    if (typeof studentId !== "string" || !studentId.trim()) {
      throw new HttpsError(
        "invalid-argument",
        "A valid student ID is required."
      );
    }

    const studentRef = db.collection("students").doc(studentId);
    const studentSnap = await studentRef.get();

    if (!studentSnap.exists) {
      throw new HttpsError("not-found", "Student not found.");
    }

    const pin = String(crypto.randomInt(100000, 1000000));
    const pinSalt = crypto.randomBytes(16).toString("hex");

    const pinHash = crypto.scryptSync(
      pin,
      pinSalt,
      64
    ).toString("hex");

    await db.collection("studentCredentials")
      .doc(studentId)
      .set({
        pinSalt,
        pinHash,
        updatedAt: FieldValue.serverTimestamp()
      });

    return {
      success: true,
      studentId,
      admissionNumber: studentSnap.data().admissionNumber,
      pin
    };
  }
);

// ======================================================
// 4. STUDENT LOGIN
// ADMISSION NUMBER + PIN + SUBJECT CODE
// ======================================================

exports.studentLogin = onCall(
  { region: REGION, enforceAppCheck: true },
  async (req) => {
    const {
      admissionNumber,
      pin,
      subjectCode
    } = req.data || {};

    if (
      typeof admissionNumber !== "string" ||
      typeof pin !== "string" ||
      typeof subjectCode !== "string" ||
      !admissionNumber.trim() ||
      !pin.trim() ||
      !subjectCode.trim() ||
      admissionNumber.length > 30 ||
      pin.length > 32 ||
      subjectCode.length > 40
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Enter your admission number, PIN and subject code."
      );
    }

    const normalizedAdmissionNumber =
      admissionNumber.trim().toUpperCase().replace(/\s+/g, "");

    const found = await db.collection("students")
      .where(
        "normalizedAdmissionNumber",
        "==",
        normalizedAdmissionNumber
      )
      .limit(2)
      .get();

    if (found.size !== 1) {
      throw new HttpsError(
        "permission-denied",
        "The login details could not be verified."
      );
    }

    const studentDoc = found.docs[0];
    const student = studentDoc.data();

    const credentialSnap = await db.collection("studentCredentials")
      .doc(studentDoc.id)
      .get();

    if (!credentialSnap.exists) {
      throw new HttpsError(
        "permission-denied",
        "The login details could not be verified."
      );
    }

    const credentials = credentialSnap.data();

    if (
      student.active !== true ||
      student.feeStatus !== "paid" ||
      !credentials.pinSalt ||
      !credentials.pinHash ||
      !matchesHash(pin, credentials.pinSalt, credentials.pinHash)
    ) {
      throw new HttpsError(
        "permission-denied",
        "The login details could not be verified."
      );
    }

    const allExams = await db.collection("examinations")
      .where("status", "==", "published")
      .get();

    const examDoc = allExams.docs.find((doc) => {
      const exam = doc.data();

      return exam.subjectCodeSalt &&
        exam.subjectCodeHash &&
        matchesHash(
          subjectCode.trim().toUpperCase(),
          exam.subjectCodeSalt,
          exam.subjectCodeHash
        );
    });

    if (!examDoc) {
      throw new HttpsError(
        "permission-denied",
        "The login details could not be verified."
      );
    }

    const exam = examDoc.data();
    const now = Date.now();

    if (exam.opensAt && now < exam.opensAt.toMillis()) {
      throw new HttpsError(
        "failed-precondition",
        "This examination has not opened yet."
      );
    }

    if (exam.closesAt && now > exam.closesAt.toMillis()) {
      throw new HttpsError(
        "failed-precondition",
        "This examination has closed."
      );
    }

    const questions = exam.questions || [];

    if (questions.length !== 60) {
      throw new HttpsError(
        "failed-precondition",
        "This examination paper is not ready."
      );
    }

    const attemptRef = db.collection("examAttempts")
      .doc(`${studentDoc.id}_${examDoc.id}`);

    const durationMinutes = Number(exam.duration) || 60;
    const deadlineMillis = now + durationMinutes * 60 * 1000;

    const closesAtMillis = exam.closesAt
      ? exam.closesAt.toMillis()
      : null;

    const finalDeadlineMillis = closesAtMillis
      ? Math.min(deadlineMillis, closesAtMillis)
      : deadlineMillis;

    await db.runTransaction(async (tx) => {
      const existing = await tx.get(attemptRef);

      if (existing.exists) {
        throw new HttpsError(
          "already-exists",
          "An attempt has already been recorded for this subject."
        );
      }

      tx.create(attemptRef, {
        studentId: studentDoc.id,
        admissionNumber: student.admissionNumber,
        studentName: student.displayName,
        examId: examDoc.id,
        subjectName: exam.subject || "Examination",
        status: "inProgress",
        startedAt: Timestamp.fromMillis(now),
        deadlineAt: Timestamp.fromMillis(finalDeadlineMillis),
        durationMinutes,
        totalQuestions: questions.length
      });
    });

    const safeQuestions = questions.map((q, i) => ({
      id: `q_${i}`,
      text: q.question,
      options: q.options
    }));

    const customToken = await admin.auth().createCustomToken(
      studentDoc.id,
      {
        role: "student",
        subjectId: examDoc.id
      }
    );

    return {
      customToken,
      displayName: student.displayName,
      admissionNumber: student.admissionNumber,
      subjectName: exam.subject || "Examination",
      durationMinutes,
      questions: safeQuestions
    };
  }
);

// ======================================================
// 5. EXAM SUBMISSION AND AUTOMATIC MARKING
// ======================================================

exports.submitExam = onCall(
  { region: REGION, enforceAppCheck: true },
  async (req) => {
    if (!req.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in to submit your examination."
      );
    }

    if (
      req.auth.token.role !== "student" ||
      !req.auth.token.subjectId
    ) {
      throw new HttpsError(
        "permission-denied",
        "Student examination access required."
      );
    }

    const examId = req.auth.token.subjectId;
    const studentId = req.auth.uid;
    const answers = req.data?.answers;

    if (
      !answers ||
      typeof answers !== "object" ||
      Array.isArray(answers)
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Answers are missing or invalid."
      );
    }

    const attemptRef = db.collection("examAttempts")
      .doc(`${studentId}_${examId}`);

    const examRef = db.collection("examinations").doc(examId);

    return db.runTransaction(async (tx) => {
      const attemptSnap = await tx.get(attemptRef);
      const examSnap = await tx.get(examRef);

      if (!attemptSnap.exists) {
        throw new HttpsError(
          "failed-precondition",
          "No examination attempt was found."
        );
      }

      if (!examSnap.exists) {
        throw new HttpsError("not-found", "Examination not found.");
      }

      const attempt = attemptSnap.data();
      const exam = examSnap.data();

      if (attempt.status !== "inProgress") {
        throw new HttpsError(
          "already-exists",
          "This examination has already been submitted."
        );
      }

      const now = Date.now();
      const deadline = attempt.deadlineAt?.toMillis();

      if (deadline && now > deadline) {
        throw new HttpsError(
          "deadline-exceeded",
          "The examination time has expired."
        );
      }

      const questions = exam.questions || [];

      if (questions.length !== attempt.totalQuestions) {
        throw new HttpsError(
          "failed-precondition",
          "The examination paper has changed. Contact the school."
        );
      }

      const validQuestionIds = new Set(
        questions.map((_, i) => `q_${i}`)
      );

      const submittedAnswers = {};
      let score = 0;

      for (const [questionId, rawAnswer] of Object.entries(answers)) {
        if (!validQuestionIds.has(questionId)) {
          throw new HttpsError(
            "invalid-argument",
            "An invalid question was submitted."
          );
        }

        if (rawAnswer === null || rawAnswer === "" || rawAnswer === undefined) {
          continue;
        }

        const answer = String(rawAnswer).toUpperCase();

        if (!["A", "B", "C", "D"].includes(answer)) {
          throw new HttpsError(
            "invalid-argument",
            "An invalid answer choice was submitted."
          );
        }

        submittedAnswers[questionId] = answer;
      }

      questions.forEach((q, i) => {
        const chosen = submittedAnswers[`q_${i}`];
        const correct = String(q.correctAnswer || "").toUpperCase();

        if (chosen && chosen === correct) {
          score++;
        }
      });

      const total = questions.length;
      const percentage = total
        ? Math.round((score / total) * 10000) / 100
        : 0;

      tx.update(attemptRef, {
        status: "submitted",
        answers: submittedAnswers,
        score,
        totalQuestions: total,
        percentage,
        submittedAt: Timestamp.fromMillis(now),
        markedAutomatically: true
      });

      return {
        success: true,
        score,
        totalQuestions: total,
        percentage,
        submitted: true
      };
    });
  }
);

// ======================================================
// 6. ENCRYPTED GOOGLE DRIVE BACKUP
// ======================================================

function seal(buffer) {
  const key = Buffer.from(KEY.value(), "base64");

  if (key.length !== 32) {
    throw new Error("Backup encryption key must decode to 32 bytes.");
  }

  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    key,
    iv
  );

  return Buffer.concat([
    Buffer.from("TOPISBK1"),
    iv,
    cipher.getAuthTag(),
    cipher.update(buffer),
    cipher.final()
  ]);
}

async function backup(triggeredBy) {
  const data = {
    school: "Top Priority International Schools",
    session: "2026/2027",
    createdAt: new Date().toISOString(),
    triggeredBy,
    collections: {}
  };

  for (const name of COLLECTIONS) {
    const snap = await db.collection(name).get();

    data.collections[name] = snap.docs.map((doc) => ({
      id: doc.id,
      data: doc.data()
    }));
  }

  // Load Google APIs only when a backup is actually requested.
  const { google } = require("googleapis");

  const creds = JSON.parse(SA.value());

  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/drive.file"]
  });

  await auth.authorize();

  const drive = google.drive({
    version: "v3",
    auth
  });

  const filename =
    `TOPIS-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.topisbak`;

  const result = await drive.files.create({
    requestBody: {
      name: filename,
      parents: [FOLDER.value()],
      mimeType: "application/octet-stream",
      description: "Encrypted school database backup"
    },
    media: {
      mimeType: "application/octet-stream",
      body: Readable.from(
        seal(Buffer.from(JSON.stringify(data)))
      )
    },
    fields: "id,name"
  });

  await db.collection("backupLogs").add({
    filename,
    driveFileId: result.data.id,
    createdAt: FieldValue.serverTimestamp(),
    triggeredBy,
    status: "success",
    encrypted: true
  });

  return {
    filename,
    driveFileId: result.data.id
  };
}

// ======================================================
// 7. DAILY AUTOMATIC BACKUP
// ======================================================

const backupOptions = {
  region: REGION,
  secrets: [SA, FOLDER, KEY],
  timeoutSeconds: 540,
  memory: "1GiB"
};

exports.dailySchoolBackup = onSchedule(
  {
    ...backupOptions,
    schedule: "0 2 * * *",
    timeZone: "Africa/Lagos"
  },
  async () => backup("scheduled")
);

// ======================================================
// 8. ADMIN: MANUAL BACKUP
// ======================================================

exports.manualSchoolBackup = onCall(
  backupOptions,
  async (req) => {
    if (!req.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Sign in first."
      );
    }

    await requireActiveAdmin(req.auth.uid);

    try {
      return await backup("admin:" + req.auth.uid);
    } catch (error) {
      console.error("Backup error:", error);

      throw new HttpsError(
        "internal",
        "Backup failed; check secure function logs."
      );
    }
  }
);

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
  deleteDoc,
  updateDoc,
  serverTimestamp,
  connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  getFunctions,
  httpsCallable,
  connectFunctionsEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

// FIREBASE CONFIGURATION
const firebaseConfig = {
  apiKey: "AIzaSyC6IAd0GgNjWlgrbiMphWpCzTAGfQExCxk",
  authDomain: "topis-exam-portal-2026.firebaseapp.com",
  projectId: "topis-exam-portal-2026",
  storageBucket: "topis-exam-portal-2026.firebasestorage.app",
  messagingSenderId: "92059949588",
  appId: "1:92059949588:web:cda8691388e0e33f00e501"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app, "europe-west1");

if (
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1"
) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  console.log("TOPIS: Exam Management connected to local emulators.");
}

// Answer keys are read from each imported Word document;
// no answer keys are hardcoded in this JavaScript.

// PAGE ELEMENTS
const examTitle = document.getElementById("examTitle");
const examClass = document.getElementById("examClass");
const examSubject = document.getElementById("examSubject");
const subjectCode = document.getElementById("subjectCode");
const examTerm = document.getElementById("examTerm");
const examYear = document.getElementById("examYear");
const examDuration = document.getElementById("examDuration");
const examInstructions = document.getElementById("examInstructions");

const questionText = document.getElementById("questionText");
const optionA = document.getElementById("optionA");
const optionB = document.getElementById("optionB");
const optionC = document.getElementById("optionC");
const optionD = document.getElementById("optionD");
const correctAnswer = document.getElementById("correctAnswer");
const questionMarks = document.getElementById("questionMarks");

const questionPreview = document.getElementById("questionPreview");
const questionCount = document.getElementById("questionCount");

const createStatus = document.getElementById("createStatus");
const manageStatus = document.getElementById("manageStatus");
const examList = document.getElementById("examList");

const createTab = document.getElementById("createTab");
const manageTab = document.getElementById("manageTab");
const createSection = document.getElementById("createSection");
const manageSection = document.getElementById("manageSection");

const addQuestionButton = document.getElementById("addQuestionButton");
const saveDraftButton = document.getElementById("saveDraftButton");
const publishExamButton = document.getElementById("publishExamButton");
const clearExamButton = document.getElementById("clearExamButton");
const logoutButton = document.getElementById("logoutButton");

const filterClass = document.getElementById("filterClass");
const filterStatus = document.getElementById("filterStatus");

let currentUser = null;
let questions = [];
let allExams = [];

// STATUS MESSAGE
function showCreateStatus(message, color = "#b42318") {
  if (!createStatus) return;
  createStatus.textContent = message;
  createStatus.style.color = color;
}

// ADMIN VERIFICATION
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "admin.html";
    return;
  }

  try {
    const adminRef = doc(db, "admins", user.uid);
    const adminSnap = await getDoc(adminRef);

    if (!adminSnap.exists() || adminSnap.data().active !== true) {
      await signOut(auth);
      window.location.href = "admin.html";
      return;
    }

    currentUser = user;
    await loadExams();
  } catch (error) {
    console.error("Administrator verification failed:", error);
    alert("Unable to verify administrator access: " + error.message);
  }
});

// LOGOUT
logoutButton?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = "admin.html";
  } catch (error) {
    alert("Logout failed: " + error.message);
  }
});

// SWITCH TABS
createTab?.addEventListener("click", () => {
  createSection?.classList.remove("hidden");
  manageSection?.classList.add("hidden");
  createTab.classList.add("active");
  manageTab?.classList.remove("active");
});

manageTab?.addEventListener("click", () => {
  manageSection?.classList.remove("hidden");
  createSection?.classList.add("hidden");
  manageTab.classList.add("active");
  createTab?.classList.remove("active");
  loadExams();
});

// ADD OBJECTIVE QUESTION (MCQ)
addQuestionButton?.addEventListener("click", () => {
  const text = questionText?.value?.trim() || "";
  const marks = Number(questionMarks?.value || 1);

  if (!text) {
    showCreateStatus("Please enter the question.");
    return;
  }

  if (!Number.isFinite(marks) || marks < 1) {
    showCreateStatus("Enter valid marks for this question.");
    return;
  }

  const options = {
    A: optionA?.value?.trim() || "",
    B: optionB?.value?.trim() || "",
    C: optionC?.value?.trim() || "",
    D: optionD?.value?.trim() || ""
  };

  if (Object.values(options).some(value => !value)) {
    showCreateStatus("Please fill in all four options.");
    return;
  }

  if (!["A", "B", "C", "D"].includes(correctAnswer?.value)) {
    showCreateStatus("Please select the correct answer.");
    return;
  }

  questions.push({
    type: "mcq",
    question: text,
    options,
    correctAnswer: correctAnswer.value,
    marks
  });

  renderQuestions();
  clearQuestionFields();
  showCreateStatus("Question added successfully.", "green");
});

// CLEAR QUESTION FIELDS
function clearQuestionFields() {
  questionText.value = "";
  optionA.value = "";
  optionB.value = "";
  optionC.value = "";
  optionD.value = "";
  correctAnswer.value = "";
  questionMarks.value = "1";
}

// DISPLAY QUESTIONS
function renderQuestions() {
  if (!questionCount || !questionPreview) return;

  questionCount.textContent = questions.length;
  questionPreview.replaceChildren();

  questions.forEach((question, index) => {
    const card = document.createElement("div");
    card.className = "question-card";

    const heading = document.createElement("strong");
    heading.textContent = `Question ${index + 1}`;

    const text = document.createElement("p");
    text.textContent = question.question;

    const type = document.createElement("small");
    type.textContent = `Objective • ${question.marks} mark(s)`;

    card.append(heading, text, type);

    if (question.type === "mcq") {
      const optionText = document.createElement("p");
      optionText.textContent =
        `A. ${question.options.A} | B. ${question.options.B} | C. ${question.options.C} | D. ${question.options.D}`;
      card.appendChild(optionText);
    }

    const answer = document.createElement("small");
    answer.textContent = question.correctAnswer
      ? `Answer key: ${question.correctAnswer}`
      : "Answer key: not assigned";

    card.appendChild(answer);

    const removeButton = document.createElement("button");
    removeButton.className = "danger";
    removeButton.textContent = "Remove Question";

    removeButton.addEventListener("click", () => {
      questions.splice(index, 1);
      renderQuestions();
    });

    card.appendChild(removeButton);
    questionPreview.appendChild(card);
  });

  if (questions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No questions added yet.";
    questionPreview.appendChild(empty);
  }
}

// WORD (.DOCX) IMPORTER
// Uses the controls already present in exam-management.html.
function addWordImporterUI() {
  const fileInput = document.getElementById("wordQuestionFile");
  const importButton = document.getElementById("importWordButton");
  const status = document.getElementById("wordImportMessage");

  if (!fileInput || !importButton || !status) {
    console.error(
      "TOPIS Word importer controls are missing from exam-management.html."
    );
    return;
  }

  // Update existing help text.
  const help = fileInput.closest(".import-area")?.querySelector("p");

  if (help) {
    help.textContent =
      "Select a .docx file containing exactly 60 numbered multiple-choice questions (A–D), followed by an ANSWER KEY heading and answers numbered 1–60 (for example: 1. B, 2. A). The questions and answers must be in the same document.";
  }

  importButton.addEventListener("click", async () => {
    const file = fileInput.files?.[0];

    if (!file) {
      setWordImportStatus(
        status,
        "Please choose a Word .docx file first.",
        "error"
      );
      return;
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
      setWordImportStatus(
        status,
        "Please save the document as Word Document (.docx).",
        "error"
      );
      return;
    }

    importButton.disabled = true;

    const originalLabel = importButton.textContent;
    importButton.textContent = "Importing...";

    setWordImportStatus(
      status,
      "Reading the questions and answer key from your Word document...",
      "info"
    );

    try {
      const mammoth = await getMammoth();

      const arrayBuffer = await file.arrayBuffer();

const result = await mammoth.convertToHtml({
  arrayBuffer
});

const rawResult = await mammoth.extractRawText({
  arrayBuffer
});

const documentHtml = result.value || "";
const rawDocumentText = rawResult.value || "";

const parsed = parseWordQuestions(documentHtml);
const answerKey = parseWordAnswerKey(rawDocumentText);

      if (parsed.length !== 60) {
        throw new Error(
          `I recognised ${parsed.length} complete multiple-choice questions, not 60. Each question must have a question number and A–D options.`
        );
      }

      const missing = [];

      for (let number = 1; number <= 60; number++) {
        if (!answerKey[number]) {
          missing.push(number);
        }
      }

      if (missing.length) {
        throw new Error(
          `The answer key is missing answer(s) for question(s): ${missing.join(", ")}. No questions were imported.`
        );
      }

      const subject = (examSubject?.value || "selected subject").trim();

      const confirmed = window.confirm(
        `Confirm ${subject} examination import\n\nI found all 60 questions and all 60 answers in this Word document. Replace the questions currently in the form?`
      );

      if (!confirmed) {
        setWordImportStatus(
          status,
          "Import cancelled. Your existing questions were kept.",
          "info"
        );
        return;
      }

      questions = parsed.map(item => ({
        type: "mcq",
        question: item.question,
        options: item.options,
        correctAnswer: answerKey[item.number],
        marks: 1
      }));

      if (examTitle && !examTitle.value.trim()) {
        examTitle.value =
          `SSS3 ${subject} First Term Examination`;
      }

      if (examClass && !examClass.value) {
        examClass.value = "SSS3";
      }

      if (examTerm && !examTerm.value) {
        examTerm.value = "First Term";
      }

      if (examInstructions && !examInstructions.value.trim()) {
        examInstructions.value = "Answer all questions.";
      }

      renderQuestions();

      setWordImportStatus(
        status,
        `Successfully imported all 60 ${subject} questions and their answer key from the Word document. Review before saving.`,
        "success"
      );

      showCreateStatus(
        `60 ${subject} questions imported successfully.`,
        "green"
      );

    } catch (error) {
      console.error("Word import error:", error);

      setWordImportStatus(
        status,
        "Import failed: " +
          (error.message || "Unable to read this Word document."),
        "error"
      );

    } finally {
      importButton.disabled = false;
      importButton.textContent = originalLabel;
    }
  });
}

// WORD IMPORT STATUS
function setWordImportStatus(element, message, type = "error") {
  if (!element) return;

  element.textContent = message;

  element.style.color =
    type === "success"
      ? "green"
      : type === "info"
        ? "#475467"
        : "#b42318";
}

// LOAD MAMMOTH ONCE
async function getMammoth() {
  if (window.mammoth) return window.mammoth;

  if (window.__topisMammothLoading) {
    return window.__topisMammothLoading;
  }

  window.__topisMammothLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");

    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.9.0/mammoth.browser.min.js";

    script.onload = () => {
      if (window.mammoth) {
        resolve(window.mammoth);
      } else {
        reject(
          new Error(
            "The Word reader loaded but could not initialise."
          )
        );
      }
    };

    script.onerror = () => reject(
      new Error(
        "Could not load the Word reader. Check your internet connection or CDN access."
      )
    );

    document.head.appendChild(script);
  });

  try {
    return await window.__topisMammothLoading;
  } finally {
    delete window.__topisMammothLoading;
  }
}

// PARSE WORD QUESTIONS
function parseWordQuestions(html) {
  const parser = new DOMParser();

  const parsedDocument = parser.parseFromString(
    String(html),
    "text/html"
  );

  let entries = Array.from(
    parsedDocument.querySelectorAll("ol > li, ol li")
  ).filter((item) => {
    return !item.parentElement?.closest("li");
  });

  // Fallback when Word questions are converted into paragraphs.
  if (entries.length === 0) {
    entries = Array.from(
      parsedDocument.querySelectorAll("p")
    );
  }

  const parsed = [];

  for (const entry of entries) {
    const text = (entry.textContent || "")
      .replace(/\u00a0/g, " ")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!text) continue;

    // Accept (A)., (A), A., and A).
    const optionPattern =
      /(?:\(\s*([A-D])\s*\.?\s*\)\s*\.?|(?:^|\s)([A-D])[.)]\s*)/gi;

    const matches = [];
    let match;

    while ((match = optionPattern.exec(text)) !== null) {
      matches.push({
        letter: (match[1] || match[2]).toUpperCase(),
        markerStart: match.index,
        valueStart: optionPattern.lastIndex
      });
    }

    if (matches.length < 4) continue;

    // Find the first complete A-B-C-D sequence.
    let sequenceStart = -1;

    for (let i = 0; i <= matches.length - 4; i++) {
      if (
        matches[i].letter === "A" &&
        matches[i + 1].letter === "B" &&
        matches[i + 2].letter === "C" &&
        matches[i + 3].letter === "D"
      ) {
        sequenceStart = i;
        break;
      }
    }

    if (sequenceStart < 0) continue;

    const optionMatches = matches.slice(
      sequenceStart,
      sequenceStart + 4
    );

    const question = text
      .slice(0, optionMatches[0].markerStart)
      .trim();

    const options = {};

    for (let i = 0; i < 4; i++) {
      const current = optionMatches[i];
      const next = optionMatches[i + 1];

      const optionEnd = next
        ? next.markerStart
        : text.length;

      options[current.letter] = text
        .slice(current.valueStart, optionEnd)
        .replace(/^[\s.:)\-]+/, "")
        .trim();
    }

    if (
      question &&
      options.A &&
      options.B &&
      options.C &&
      options.D
    ) {
      parsed.push({
        number: parsed.length + 1,
        question,
        options
      });
    }
  }

  // Fallback for documents returned as one large paragraph.
  if (parsed.length === 0) {
    const bodyText = (
      parsedDocument.body.textContent || ""
    )
      .replace(/\u00a0/g, " ")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const questionStarts = [];

    const startPattern = /(?:^|\s)(\d{1,2})[.)]\s+/g;

    let startMatch;

    while ((startMatch = startPattern.exec(bodyText)) !== null) {
      const number = Number(startMatch[1]);

      if (number >= 1 && number <= 60) {
        questionStarts.push({
          number,
          start: startMatch.index + startMatch[0].length
        });
      }
    }

    for (let i = 0; i < questionStarts.length; i++) {
      const current = questionStarts[i];
      const next = questionStarts[i + 1];

      const block = bodyText.slice(
        current.start,
        next
          ? next.start - next.number.toString().length - 2
          : undefined
      );

      const optionPattern =
        /\(\s*([A-D])\s*\.?\s*\)\s*\.?/gi;

      const optionMatches = [...block.matchAll(optionPattern)];

      if (optionMatches.length < 4) continue;

      const firstFour = optionMatches.slice(0, 4);

      if (
        firstFour
          .map(x => x[1].toUpperCase())
          .join("") !== "ABCD"
      ) {
        continue;
      }

      const question = block
        .slice(0, firstFour[0].index)
        .trim();

      const options = {};

      firstFour.forEach((item, index) => {
        const start = item.index + item[0].length;

        const end = firstFour[index + 1]?.index ?? block.length;

        options[item[1].toUpperCase()] = block
          .slice(start, end)
          .trim();
      });

      if (
        question &&
        options.A &&
        options.B &&
        options.C &&
        options.D
      ) {
        parsed.push({
          number: current.number,
          question,
          options
        });
      }
    }
  }

  // Examination order is the question order.
  return parsed.slice(0, 60).map((item, index) => ({
    ...item,
    number: index + 1
  }));
}

// READ ANSWER KEY FROM THE SAME WORD DOCUMENT
// Supports typed answers (1. A, 2. B), Word auto-numbered lists,
// and answer letters placed on separate lines after ANSWER KEY.
// READ ANSWER KEY DIRECTLY FROM WORD DOCUMENT TEXT

function parseWordAnswerKey(rawText) {
  // Convert HTML or Word content into plain text.
  let text = String(rawText || "");

  if (text.includes("<") && text.includes(">")) {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(text, "text/html");
    text = parsed.body.textContent || "";
  }

  // Normalise Word formatting and spaces.
  text = text
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();

  // Find ANSWER KEY heading.
  const heading = /\bANSWER\s*KEY\b\s*:?\s*/i;
  const headingMatch = heading.exec(text);

  if (!headingMatch) {
    throw new Error(
      'The Word document has no "ANSWER KEY" heading. Add it after the 60 questions.'
    );
  }

  // Read only the section after ANSWER KEY.
  const keyText = text.slice(
    headingMatch.index + headingMatch[0].length
  );

  const answerKey = {};

  const answerPattern =
    /^\s*(\d{1,2})\s*[.)\-:]?\s*\(?([A-D])\)?\s*$/gm;

  let match;

  while ((match = answerPattern.exec(keyText)) !== null) {
    const number = Number(match[1]);
    const letter = match[2].toUpperCase();

    if (number < 1 || number > 60) continue;

    if (
      answerKey[number] &&
      answerKey[number] !== letter
    ) {
      throw new Error(
        `Conflicting answers found for question ${number}.`
      );
    }

    answerKey[number] = letter;
  }

  // Check that all 60 answers exist.
  const missing = [];

  for (let i = 1; i <= 60; i++) {
    if (!answerKey[i]) {
      missing.push(i);
    }
  }

  if (missing.length) {
    throw new Error(
      `Answer key detected, but these answers are missing: ${missing.join(", ")}.`
    );
  }

  return answerKey;
}

// GET EXAMINATION DETAILS
function getExamDetails(status) {
  return {
    title: examTitle.value.trim(),
    class: examClass.value,
    subject: examSubject.value.trim(),
    term: examTerm.value,
    academicYear: examYear.value.trim(),
    duration: Number(examDuration.value),
    instructions: examInstructions.value.trim(),
    questions,
    questionCount: questions.length,
    status
  };
}

// SAVE EXAMINATION
async function saveExam(status) {
  if (!currentUser) {
    showCreateStatus("Administrator is not signed in.");
    return;
  }

  const data = getExamDetails(status);
  const code = subjectCode.value.trim();

  if (
    !data.title ||
    !data.class ||
    !data.subject ||
    !data.term ||
    !data.academicYear ||
    !data.duration ||
    !code
  ) {
    showCreateStatus(
      "Complete all details, including the subject code."
    );
    return;
  }

  if (
    !Number.isFinite(data.duration) ||
    data.duration < 1
  ) {
    showCreateStatus(
      "Examination duration must be at least 1 minute."
    );
    return;
  }

  if (questions.length !== 60) {
    showCreateStatus(
      "Please add exactly 60 questions before saving."
    );
    return;
  }

  const invalidQuestion = questions.find(q =>
    q.type !== "mcq" ||
    !q.question ||
    !q.options ||
    !["A", "B", "C", "D"].every(key =>
      typeof q.options[key] === "string" &&
      q.options[key].trim()
    ) ||
    !["A", "B", "C", "D"].includes(q.correctAnswer)
  );

  if (invalidQuestion) {
    showCreateStatus(
      "Every question must have four options and a correct answer (A–D)."
    );
    return;
  }

  if (saveDraftButton) {
    saveDraftButton.disabled = true;
  }

  if (publishExamButton) {
    publishExamButton.disabled = true;
  }

  showCreateStatus(
    "Saving examination...",
    "#68718c"
  );

  try {
    const saveSecurely = httpsCallable(
      functions,
      "saveExamination"
    );

    await saveSecurely({
      ...data,
      className: data.class,
      subjectCode: code
    });

    showCreateStatus(
      status === "published"
        ? "Examination published successfully!"
        : "Examination saved as draft!",
      "green"
    );

    clearExamForm();
    subjectCode.value = "";

    await loadExams();

  } catch (error) {
    console.error("Save examination error:", error);

    showCreateStatus(
      "Could not save examination: " + error.message
    );

  } finally {
    if (saveDraftButton) {
      saveDraftButton.disabled = false;
    }

    if (publishExamButton) {
      publishExamButton.disabled = false;
    }
  }
}

saveDraftButton?.addEventListener(
  "click",
  () => saveExam("draft")
);

publishExamButton?.addEventListener(
  "click",
  () => saveExam("published")
);

// CLEAR FORM
clearExamButton?.addEventListener("click", () => {
  if (
    confirm(
      "Clear all examination details and questions?"
    )
  ) {
    clearExamForm();
  }
});

function clearExamForm() {
  examTitle.value = "";
  examClass.value = "";
  examSubject.value = "";
  subjectCode.value = "";
  examTerm.value = "";
  examYear.value = "";
  examDuration.value = "";
  examInstructions.value = "";

  questions = [];

  renderQuestions();
}

// LOAD EXAMINATIONS
async function loadExams() {
  if (!currentUser || !examList) return;

  examList.textContent = "Loading examinations...";

  if (manageStatus) {
    manageStatus.textContent = "";
  }

  try {
    const snapshot = await getDocs(
      collection(db, "examinations")
    );

    allExams = [];

    snapshot.forEach((examDoc) => {
      allExams.push({
        id: examDoc.id,
        ...examDoc.data()
      });
    });

    allExams.sort((a, b) => {
      const timeA = a.createdAt?.toMillis?.() || 0;
      const timeB = b.createdAt?.toMillis?.() || 0;

      return timeB - timeA;
    });

    renderExams();

  } catch (error) {
    console.error("Load examinations error:", error);

    examList.textContent =
      "Unable to load examinations.";

    if (manageStatus) {
      manageStatus.textContent = error.message;
    }
  }
}

// DISPLAY EXAMINATIONS
function renderExams() {
  if (!examList) return;

  examList.replaceChildren();

  const selectedClass = filterClass?.value || "";
  const selectedStatus = filterStatus?.value || "";

  const filtered = allExams.filter(exam =>
    (!selectedClass || exam.class === selectedClass) &&
    (!selectedStatus || exam.status === selectedStatus)
  );

  if (filtered.length === 0) {
    const empty = document.createElement("div");

    empty.className = "empty";
    empty.textContent = "No examinations found.";

    examList.appendChild(empty);
    return;
  }

  filtered.forEach(exam => {
    const card = document.createElement("div");
    card.className = "exam-card";

    const badge = document.createElement("span");
    badge.className = "badge";

    if (exam.status === "published") {
      badge.classList.add("published");
    }

    badge.textContent =
      exam.status === "published"
        ? "PUBLISHED"
        : "DRAFT";

    const title = document.createElement("h3");
    title.textContent =
      exam.title || "Untitled examination";

    const details = document.createElement("p");
    details.textContent =
      `${exam.class || ""} • ${exam.subject || ""} • ${exam.term || ""}`;

    const year = document.createElement("p");
    year.textContent =
      "Academic year: " + (exam.academicYear || "N/A");

    const duration = document.createElement("p");
    duration.textContent =
      "Duration: " + (exam.duration || 0) + " minutes";

    const count = document.createElement("p");
    count.textContent =
      "Questions: " +
      (exam.questionCount || exam.questions?.length || 0);

    const statusButton = document.createElement("button");
    statusButton.className = "secondary";

    statusButton.textContent =
      exam.status === "published"
        ? "Unpublish"
        : "Publish";

    statusButton.addEventListener(
      "click",
      () => changeExamStatus(exam)
    );

    const deleteButton = document.createElement("button");
    deleteButton.className = "danger";
    deleteButton.textContent = "Delete";

    deleteButton.addEventListener(
      "click",
      () => deleteExam(exam)
    );

    card.append(
      badge,
      title,
      details,
      year,
      duration,
      count,
      statusButton,
      deleteButton
    );

    examList.appendChild(card);
  });
}

// FILTERS
filterClass?.addEventListener(
  "change",
  renderExams
);

filterStatus?.addEventListener(
  "change",
  renderExams
);

// PUBLISH OR UNPUBLISH
async function changeExamStatus(exam) {
  const newStatus =
    exam.status === "published"
      ? "draft"
      : "published";

  try {
    await updateDoc(
      doc(db, "examinations", exam.id),
      {
        status: newStatus,
        updatedAt: serverTimestamp()
      }
    );

    await loadExams();

    if (manageStatus) {
      manageStatus.textContent =
        "Examination status updated.";

      manageStatus.style.color = "green";
    }

  } catch (error) {
    console.error(error);

    if (manageStatus) {
      manageStatus.textContent =
        "Unable to update: " + error.message;
    }
  }
}

// DELETE EXAMINATION
async function deleteExam(exam) {
  const confirmed = confirm(
    "Are you sure you want to delete this examination?\n\n" +
    exam.title +
    "\n\nThis action cannot be undone."
  );

  if (!confirmed) return;

  try {
    await deleteDoc(
      doc(db, "examinations", exam.id)
    );

    await loadExams();

    if (manageStatus) {
      manageStatus.textContent =
        "Examination deleted successfully.";

      manageStatus.style.color = "green";
    }

  } catch (error) {
    console.error(error);

    if (manageStatus) {
      manageStatus.textContent =
        "Unable to delete: " + error.message;
    }
  }
}

// INITIAL DISPLAY
renderQuestions();
addWordImporterUI();

console.log(
  "TOPIS Examination Management initialized."
);
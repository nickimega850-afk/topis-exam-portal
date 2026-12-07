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

// VERIFIED BIOLOGY ANSWER KEY (1-60)
const BIOLOGY_ANSWER_KEY = {
  1: "B", 2: "C", 3: "B", 4: "A", 5: "C",
  6: "B", 7: "B", 8: "B", 9: "B", 10: "B",
  11: "B", 12: "B", 13: "B", 14: "B", 15: "B",
  16: "B", 17: "B", 18: "C", 19: "B", 20: "B",
  21: "B", 22: "B", 23: "C", 24: "B", 25: "B",
  26: "C", 27: "B", 28: "A", 29: "B", 30: "A",
  31: "B", 32: "B", 33: "B", 34: "A", 35: "A",
  36: "B", 37: "C", 38: "A", 39: "B", 40: "C",
  41: "B", 42: "B", 43: "C", 44: "B", 45: "B",
  46: "B", 47: "B", 48: "B", 49: "B", 50: "B",
  51: "B", 52: "A", 53: "B", 54: "B", 55: "B",
  56: "B", 57: "B", 58: "A", 59: "B", 60: "B"
};

// PAGE ELEMENTS
const examTitle = document.getElementById("examTitle");
const examClass = document.getElementById("examClass");
const examSubject = document.getElementById("examSubject");
const subjectCode = document.getElementById("subjectCode");
const examTerm = document.getElementById("examTerm");
const examYear = document.getElementById("examYear");
const examDuration = document.getElementById("examDuration");
const examInstructions = document.getElementById("examInstructions");

const questionType = document.getElementById("questionType");
const questionText = document.getElementById("questionText");
const optionA = document.getElementById("optionA");
const optionB = document.getElementById("optionB");
const optionC = document.getElementById("optionC");
const optionD = document.getElementById("optionD");
const correctAnswer = document.getElementById("correctAnswer");
const theoryAnswer = document.getElementById("theoryAnswer");
const questionMarks = document.getElementById("questionMarks");

const optionsArea = document.getElementById("optionsArea");
const theoryArea = document.getElementById("theoryArea");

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

// QUESTION TYPE
questionType?.addEventListener("change", () => {
  const isObjective = questionType.value === "mcq";
  optionsArea?.classList.toggle("hidden", !isObjective);
  theoryArea?.classList.toggle("hidden", isObjective);
});

// ADD QUESTION
addQuestionButton?.addEventListener("click", () => {
  const text = questionText.value.trim();
  const marks = Number(questionMarks.value);

  if (!text) {
    showCreateStatus("Please enter the question.");
    return;
  }

  if (!Number.isFinite(marks) || marks < 1) {
    showCreateStatus("Enter valid marks for this question.");
    return;
  }

  let question;

  if (questionType.value === "mcq") {
    const options = {
      A: optionA.value.trim(),
      B: optionB.value.trim(),
      C: optionC.value.trim(),
      D: optionD.value.trim()
    };

    if (Object.values(options).some(value => !value)) {
      showCreateStatus("Please fill in all four options.");
      return;
    }

    if (!["A", "B", "C", "D"].includes(correctAnswer.value)) {
      showCreateStatus("Please select the correct answer.");
      return;
    }

    question = {
      type: "mcq",
      question: text,
      options,
      correctAnswer: correctAnswer.value,
      marks
    };
  } else {
    question = {
      type: "theory",
      question: text,
      suggestedAnswer: theoryAnswer.value.trim(),
      marks
    };
  }

  questions.push(question);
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
  theoryAnswer.value = "";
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
    type.textContent =
      `${question.type === "mcq" ? "Objective" : "Theory"} • ${question.marks} mark(s)`;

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

// WORD (.DOCX) IMPORTER UI
function addWordImporterUI() {
  if (document.getElementById("topisWordImporter")) return;

  const importer = document.createElement("section");
  importer.id = "topisWordImporter";
  importer.style.cssText =
    "margin:18px 0;padding:16px;border:1px solid #d0d5dd;border-radius:12px;background:#f8fafc;";

  const heading = document.createElement("h3");
  heading.textContent = "Import Questions from Word";

  const help = document.createElement("p");
  help.textContent =
    "Choose a .docx file containing 60 numbered multiple-choice questions. The importer supports Word automatic numbering and inline options such as (A)., (B)., (C). and (D). Biology imports can use the saved answer key.";

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  fileInput.id = "topisWordFile";

  const importButton = document.createElement("button");
  importButton.type = "button";
  importButton.textContent = "Import Word Questions";
  importButton.style.cssText = "margin:10px 8px 0 0;padding:10px 16px;cursor:pointer;";

  const status = document.createElement("p");
  status.id = "topisWordImportStatus";
  status.setAttribute("role", "status");
  status.style.cssText = "margin-top:10px;font-weight:600;";

  importer.append(heading, help, fileInput, importButton, status);

  if (questionPreview?.parentElement) {
    questionPreview.parentElement.insertBefore(importer, questionPreview);
  } else if (addQuestionButton?.parentElement) {
    addQuestionButton.parentElement.appendChild(importer);
  } else {
    createSection?.appendChild(importer);
  }

  importButton.addEventListener("click", async () => {
    const file = fileInput.files?.[0];

    if (!file) {
      setWordImportStatus(status, "Please choose a Word .docx file first.", "error");
      return;
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
      setWordImportStatus(
        status,
        "This importer needs a .docx file. Open the document in Word and use Save As → Word Document (.docx).",
        "error"
      );
      return;
    }

    importButton.disabled = true;
    importButton.textContent = "Importing...";
    setWordImportStatus(status, "Reading your Word document...", "info");

    try {
      const mammoth = await getMammoth();
      const arrayBuffer = await file.arrayBuffer();

      // convertToHtml preserves Word's automatic numbered-list structure.
      const result = await mammoth.convertToHtml({ arrayBuffer });
      const parsed = parseWordQuestions(result.value || "");

      if (parsed.length !== 60) {
        throw new Error(
          `I recognised ${parsed.length} complete multiple-choice questions, not 60. The importer now reads Word's automatic numbering and inline (A).–(D). options. Please check that all 60 questions are present.`
        );
      }

      const subjectName = (examSubject?.value || "").trim().toLowerCase();
      if (subjectName !== "biology") {
        throw new Error(
          "The saved automatic answer key is for Biology only. Select Biology in the Subject field before importing this paper."
        );
      }

      const incomplete = parsed.find((item, index) => {
        const key = BIOLOGY_ANSWER_KEY[index + 1];
        return !key || !["A", "B", "C", "D"].includes(key) ||
          !item.question || !item.options.A || !item.options.B ||
          !item.options.C || !item.options.D;
      });

      if (incomplete) {
        throw new Error(
          `Question ${incomplete.number} is incomplete. No questions were imported.`
        );
      }

      const confirmed = window.confirm(
        `I recognised all ${parsed.length} Biology questions and matched the saved answer key. Replace the questions currently in the form?`
      );
      if (!confirmed) {
        setWordImportStatus(status, "Import cancelled. Your existing questions were kept.", "info");
        return;
      }

      questions = parsed.map((item, index) => ({
        type: "mcq",
        question: item.question,
        options: item.options,
        correctAnswer: BIOLOGY_ANSWER_KEY[index + 1],
        marks: 1
      }));

      if (examTitle && !examTitle.value.trim()) {
        examTitle.value = "SS3 Biology First Term Examination";
      }
      if (examClass && !examClass.value) examClass.value = "SSS 3";
      if (examTerm && !examTerm.value) examTerm.value = "First Term";
      if (examInstructions && !examInstructions.value.trim()) {
        examInstructions.value = "Answer all questions.";
      }

      renderQuestions();
      setWordImportStatus(
        status,
        "Successfully imported all 60 Biology questions and matched the saved answer key. Review the questions before saving.",
        "success"
      );
      showCreateStatus("60 Biology questions imported successfully.", "green");
      console.log("TOPIS Word import successful:", questions);

    } catch (error) {
      console.error("Word import error:", error);
      setWordImportStatus(status, "Import failed: " + (error.message || "Unable to read this Word document."), "error");
    } finally {
      importButton.disabled = false;
      importButton.textContent = "Import Word Questions";
    }
  });
}

function setWordImportStatus(element, message, type = "error") {
  if (!element) return;
  element.textContent = message;
  element.style.color = type === "success"
    ? "green"
    : type === "info"
      ? "#475467"
      : "#b42318";
}

// LOAD MAMMOTH ONCE. This avoids the failing dynamic ESM import.
async function getMammoth() {
  if (window.mammoth) return window.mammoth;
  if (window.__topisMammothLoading) return window.__topisMammothLoading;

  window.__topisMammothLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.9.0/mammoth.browser.min.js";
    script.onload = () => {
      if (window.mammoth) resolve(window.mammoth);
      else reject(new Error("The Word reader loaded but could not initialise."));
    };
    script.onerror = () => reject(
      new Error("Could not load the Word reader. Check your internet connection or CDN access.")
    );
    document.head.appendChild(script);
  });

  try {
    return await window.__topisMammothLoading;
  } finally {
    delete window.__topisMammothLoading;
  }
}

// PARSE THE ACTUAL DOCX STRUCTURE.
// Word automatic numbering is retained as <ol><li> by Mammoth.
// The paper's options are inline and use labels such as (A). and (B).
function parseWordQuestions(html) {
  const parser = new DOMParser();
  const parsedDocument = parser.parseFromString(String(html), "text/html");

  let entries = Array.from(
    parsedDocument.querySelectorAll("ol > li, ol li")
  ).filter((item, index, all) => {
    // Avoid counting nested list items twice.
    return !item.parentElement?.closest("li");
  });

  // Some Word documents are converted into paragraphs rather than lists.
  if (entries.length === 0) {
    entries = Array.from(parsedDocument.querySelectorAll("p"));
  }

  const parsed = [];

  for (const entry of entries) {
    const text = (entry.textContent || "")
      .replace(/\u00a0/g, " ")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!text) continue;

    // Accept (A)., (A), A., and A) while avoiding ordinary words.
    const optionPattern = /(?:\(\s*([A-D])\s*\.?\s*\)\s*\.?|(?:^|\s)([A-D])[.)]\s*)/gi;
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

    // Keep the first complete A-B-C-D sequence in this question item.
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

    const optionMatches = matches.slice(sequenceStart, sequenceStart + 4);
    const question = text.slice(0, optionMatches[0].markerStart).trim();
    const options = {};

    for (let i = 0; i < 4; i++) {
      const current = optionMatches[i];
      const next = optionMatches[i + 1];
      const optionEnd = next ? next.markerStart : text.length;
      options[current.letter] = text
        .slice(current.valueStart, optionEnd)
        .replace(/^[\s.:)\-]+/, "")
        .trim();
    }

    if (
      question && options.A && options.B && options.C && options.D
    ) {
      parsed.push({
        number: parsed.length + 1,
        question,
        options
      });
    }
  }

  // Fallback for documents where Mammoth returns one large paragraph
  // instead of separate list items: split at explicit question numbers.
  if (parsed.length === 0) {
    const bodyText = (parsedDocument.body.textContent || "")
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
      const block = bodyText.slice(current.start, next ? next.start - next.number.toString().length - 2 : undefined);
      const optionPattern = /\(\s*([A-D])\s*\.?\s*\)\s*\.?/gi;
      const optionMatches = [...block.matchAll(optionPattern)];
      if (optionMatches.length < 4) continue;

      const firstFour = optionMatches.slice(0, 4);
      if (firstFour.map(x => x[1].toUpperCase()).join("") !== "ABCD") continue;
      const question = block.slice(0, firstFour[0].index).trim();
      const options = {};
      firstFour.forEach((item, index) => {
        const start = item.index + item[0].length;
        const end = firstFour[index + 1]?.index ?? block.length;
        options[item[1].toUpperCase()] = block.slice(start, end).trim();
      });
      if (question && options.A && options.B && options.C && options.D) {
        parsed.push({ number: current.number, question, options });
      }
    }
  }

  // The list item order is the examination order. Require exactly 60.
  return parsed.slice(0, 60).map((item, index) => ({
    ...item,
    number: index + 1
  }));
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
    !data.title || !data.class || !data.subject || !data.term ||
    !data.academicYear || !data.duration || !code
  ) {
    showCreateStatus("Complete all details, including the subject code.");
    return;
  }

  if (!Number.isFinite(data.duration) || data.duration < 1) {
    showCreateStatus("Examination duration must be at least 1 minute.");
    return;
  }

  if (questions.length !== 60) {
    showCreateStatus("Please add exactly 60 questions before saving.");
    return;
  }

  const invalidQuestion = questions.find(q =>
    q.type !== "mcq" ||
    !q.question ||
    !q.options ||
    !["A", "B", "C", "D"].every(key =>
      typeof q.options[key] === "string" && q.options[key].trim()
    ) ||
    !["A", "B", "C", "D"].includes(q.correctAnswer)
  );

  if (invalidQuestion) {
    showCreateStatus(
      "Every question must have four options and a correct answer (A–D)."
    );
    return;
  }

  if (saveDraftButton) saveDraftButton.disabled = true;
  if (publishExamButton) publishExamButton.disabled = true;
  showCreateStatus("Saving examination...", "#68718c");

  try {
    const saveSecurely = httpsCallable(functions, "saveExamination");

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
    showCreateStatus("Could not save examination: " + error.message);
  } finally {
    if (saveDraftButton) saveDraftButton.disabled = false;
    if (publishExamButton) publishExamButton.disabled = false;
  }
}

saveDraftButton?.addEventListener("click", () => saveExam("draft"));
publishExamButton?.addEventListener("click", () => saveExam("published"));

// CLEAR FORM
clearExamButton?.addEventListener("click", () => {
  if (confirm("Clear all examination details and questions?")) {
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
  if (manageStatus) manageStatus.textContent = "";

  try {
    const snapshot = await getDocs(collection(db, "examinations"));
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
    examList.textContent = "Unable to load examinations.";
    if (manageStatus) manageStatus.textContent = error.message;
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
    if (exam.status === "published") badge.classList.add("published");
    badge.textContent = exam.status === "published" ? "PUBLISHED" : "DRAFT";

    const title = document.createElement("h3");
    title.textContent = exam.title || "Untitled examination";

    const details = document.createElement("p");
    details.textContent =
      `${exam.class || ""} • ${exam.subject || ""} • ${exam.term || ""}`;

    const year = document.createElement("p");
    year.textContent = "Academic year: " + (exam.academicYear || "N/A");

    const duration = document.createElement("p");
    duration.textContent = "Duration: " + (exam.duration || 0) + " minutes";

    const count = document.createElement("p");
    count.textContent =
      "Questions: " + (exam.questionCount || exam.questions?.length || 0);

    const statusButton = document.createElement("button");
    statusButton.className = "secondary";
    statusButton.textContent =
      exam.status === "published" ? "Unpublish" : "Publish";
    statusButton.addEventListener("click", () => changeExamStatus(exam));

    const deleteButton = document.createElement("button");
    deleteButton.className = "danger";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteExam(exam));

    card.append(
      badge, title, details, year, duration, count,
      statusButton, deleteButton
    );
    examList.appendChild(card);
  });
}

// FILTERS
filterClass?.addEventListener("change", renderExams);
filterStatus?.addEventListener("change", renderExams);

// PUBLISH OR UNPUBLISH
async function changeExamStatus(exam) {
  const newStatus = exam.status === "published" ? "draft" : "published";

  try {
    await updateDoc(doc(db, "examinations", exam.id), {
      status: newStatus,
      updatedAt: serverTimestamp()
    });

    await loadExams();
    if (manageStatus) {
      manageStatus.textContent = "Examination status updated.";
      manageStatus.style.color = "green";
    }
  } catch (error) {
    console.error(error);
    if (manageStatus) {
      manageStatus.textContent = "Unable to update: " + error.message;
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
    await deleteDoc(doc(db, "examinations", exam.id));
    await loadExams();

    if (manageStatus) {
      manageStatus.textContent = "Examination deleted successfully.";
      manageStatus.style.color = "green";
    }
  } catch (error) {
    console.error(error);
    if (manageStatus) {
      manageStatus.textContent = "Unable to delete: " + error.message;
    }
  }
}

// INITIAL DISPLAY
renderQuestions()
addWordImporterUI();
console.log("TOPIS Examination Management initialized.");


import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";
import { getAuth, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyC6IAd0G8gNjWlgrbiMphWpCzTAGfQExCxk",
  authDomain: "topis-exam-portal-2026.firebaseapp.com",
  projectId: "topis-exam-portal-2026",
  appId: "1:92059949588:web:4ad82a3495d8bcd000e501"
};

const app = initializeApp(firebaseConfig);
const functions = getFunctions(app, "europe-west1");
const auth = getAuth(app);
const loginCall = httpsCallable(functions, "studentLogin");

const $ = id => document.getElementById(id);

let questions = [];
let answers = {};
let index = 0;
let timerId = null;
let remaining = 0;


// RANDOMIZE QUESTION ORDER
function shuffleQuestions(arr) {
  const shuffled = [...arr];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}


// SHOW OR HIDE PIN
if ($("togglePin")) {
  $("togglePin").onclick = () => {
    const x = $("studentPin");
    x.type = x.type === "password" ? "text" : "password";
    $("togglePin").textContent =
      x.type === "password" ? "Show" : "Hide";
  };
}


// STATUS MESSAGE
function status(message, ok = false) {
  $("status").textContent = message;
  $("status").className = "status" + (ok ? " ok" : "");
}


// STUDENT LOGIN
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  const button = $("loginButton");
  button.disabled = true;

  status("Verifying your examination access…");

  try {
    // Supports either input ID while the HTML is being updated.
    const admissionInput =
      $("admissionNumber") || $("studentName");

    if (!admissionInput) {
      throw new Error("Admission Number field was not found.");
    }

    const admissionNumber = admissionInput.value.trim();
    const pin = $("studentPin").value.trim();
    const subjectCode = $("subjectCode").value.trim();

    if (!admissionNumber || !pin || !subjectCode) {
      throw new Error("Please complete all login fields.");
    }

    const r = await loginCall({
      admissionNumber: admissionNumber,
      studentName: admissionNumber,
      pin: pin,
      subjectCode: subjectCode
    });

    if (!r.data || !r.data.customToken) {
      throw new Error("Login service response is incomplete.");
    }

    await signInWithCustomToken(auth, r.data.customToken);

    $("student-login").classList.add("hidden");
    $("examShell").classList.remove("hidden");

    $("examSubject").textContent =
      r.data.subjectName || "Examination";

    $("candidateLabel").textContent =
      r.data.displayName || "";

    questions = shuffleQuestions(r.data.questions || []);

    if (questions.length !== 60) {
      $("questionText").textContent =
        "The examination paper is not yet published. Contact the school administrator.";
      return;
    }

    answers = {};
    index = 0;

    draw();
    startTimer(Number(r.data.durationMinutes) || 60);

  } catch (err) {
    console.error("Student login error:", err);

    status(
      err.message || "Unable to sign in. Contact the school."
    );

  } finally {
    button.disabled = false;
    button.innerHTML = 'Login <span>→</span>';
  }
});


// DISPLAY QUESTION
function draw() {
  const q = questions[index];

  if (!q) return;

  $("questionCount").textContent =
    `Question ${index + 1} of 60`;

  $("questionNumber").textContent =
    `QUESTION ${index + 1}`;

  $("questionText").textContent = q.text || "";

  $("options").replaceChildren();

  ["A", "B", "C", "D"].forEach(k => {
    const label = document.createElement("label");
    label.className = "option";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = "answer";
    input.checked = answers[index] === k;

    input.onchange = () => {
      answers[index] = k;
      progress();
    };

    const span = document.createElement("span");
    span.textContent = `${k}. ${q.options?.[k] || ""}`;

    label.append(input, span);
    $("options").append(label);
  });

  $("previousButton").disabled = index === 0;
  $("nextButton").disabled = index === 59;

  grid();
  progress();
}


// QUESTION NAVIGATION GRID
function grid() {
  $("questionGrid").replaceChildren();

  questions.forEach((_, n) => {
    const button = document.createElement("button");

    button.textContent = n + 1;

    button.className =
      (answers[n] ? "answered " : "") +
      (n === index ? "current" : "");

    button.onclick = () => {
      index = n;
      draw();
    };

    $("questionGrid").append(button);
  });
}


// ANSWER PROGRESS
function progress() {
  const count = Object.keys(answers).length;

  $("progressText").textContent =
    `Answered: ${count} | Unanswered: ${60 - count}`;

  $("progressBar").style.width =
    `${count / 60 * 100}%`;

  grid();
}


// NEXT QUESTION
$("nextButton").onclick = () => {
  if (index < 59) {
    index++;
    draw();
  }
};


// PREVIOUS QUESTION
$("previousButton").onclick = () => {
  if (index > 0) {
    index--;
    draw();
  }
};


// SUBMIT BUTTON
$("submitButton").onclick = confirmSubmit;


// KEYBOARD SHORTCUTS
document.addEventListener("keydown", e => {
  if (
    $("examShell").classList.contains("hidden") ||
    ["INPUT", "TEXTAREA"].includes(
      document.activeElement?.tagName
    )
  ) return;

  const key = e.key.toLowerCase();

  if (key === "n") $("nextButton").click();
  if (key === "p") $("previousButton").click();
  if (key === "s") confirmSubmit();
});


// EXAMINATION TIMER
function startTimer(minutes) {
  remaining = minutes * 60;

  clearInterval(timerId);

  const tick = () => {
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;

    $("timer").textContent =
      `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;

    if (remaining <= 0) {
      clearInterval(timerId);
      submitExam(true);
      return;
    }

    remaining--;
  };

  tick();
  timerId = setInterval(tick, 1000);
}


// CONFIRM SUBMISSION
function confirmSubmit() {
  const count = Object.keys(answers).length;

  if (confirm(
    `Submit your examination?\n\nAnswered: ${count}\nUnanswered: ${60 - count}\n\nThis action cannot be undone.`
  )) {
    submitExam(false);
  }
}


// SUBMISSION PLACEHOLDER
function submitExam(auto) {
  clearInterval(timerId);

  alert(
    auto
      ? "Time is up. Your answers have not been submitted because the server-side submission service is not connected."
      : "The submission service is not connected yet. Your answers have not been submitted."
  );
}

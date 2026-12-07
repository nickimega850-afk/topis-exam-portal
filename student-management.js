
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  getDocs,
  collection,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  getFunctions,
  httpsCallable,
  connectFunctionsEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";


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


// Connect local emulators
if (
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1"
) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);

  console.log("TOPIS: Firebase emulators connected.");
}


// Backend functions
const registerStudentFunction =
  httpsCallable(functions, "registerStudent");

const resetStudentPinFunction =
  httpsCallable(functions, "resetStudentPin");


// HTML elements
const form = document.getElementById("studentForm");
const studentList = document.getElementById("studentList");
const formMessage = document.getElementById("formMessage");
const listMessage = document.getElementById("listMessage");
const searchInput = document.getElementById("searchStudent");
const saveButton = document.getElementById("saveStudent");

let currentStudents = [];
let currentUser = null;
let adminVerified = false;


function showMessage(element, message, isError = false) {
  if (!element) return;

  element.textContent = message;
  element.style.color = isError ? "#b42318" : "#16803c";
}


function normalizeName(name) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}


async function verifyAdmin(user) {
  const adminSnapshot = await getDoc(
    doc(db, "admins", user.uid)
  );

  if (
    !adminSnapshot.exists() ||
    adminSnapshot.data().active !== true
  ) {
    throw new Error(
      "Your account is not an active TOPIS administrator."
    );
  }

  adminVerified = true;
  currentUser = user;

  showMessage(listMessage, "Administrator verified.");

  await loadStudents();
}


// LOAD STUDENTS
async function loadStudents() {
  if (!adminVerified) return;

  studentList.innerHTML =
    '<tr><td colspan="6">Loading students...</td></tr>';

  try {
    const snapshot = await getDocs(
      collection(db, "students")
    );

    currentStudents = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderStudents();

  } catch (error) {
    console.error("STUDENT LOAD ERROR:", error);

    studentList.innerHTML =
      '<tr><td colspan="6">Unable to load students.</td></tr>';

    showMessage(listMessage, error.message, true);
  }
}


// DISPLAY STUDENTS
function renderStudents() {
  const search = searchInput.value.trim().toLowerCase();

  const filtered = currentStudents.filter(student => {
    return (
      (student.displayName || "").toLowerCase().includes(search) ||
      (student.className || "").toLowerCase().includes(search) ||
      (student.admissionNumber || "").toLowerCase().includes(search)
    );
  });

  studentList.innerHTML = "";

  if (!filtered.length) {
    studentList.innerHTML =
      '<tr><td colspan="6">No students found.</td></tr>';
    return;
  }

  filtered.forEach(student => {
    const tr = document.createElement("tr");

    const values = [
      student.admissionNumber || "Not assigned",
      student.displayName || "Unnamed",
      student.className || "Not assigned",
      student.feeStatus || "unpaid",
      student.active === true ? "Active" : "Inactive"
    ];

    values.forEach(value => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.appendChild(td);
    });

    const actions = document.createElement("td");

    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.className = "action-btn edit-btn";
    edit.addEventListener("click", () => editStudent(student));

    const fee = document.createElement("button");
    fee.textContent =
      student.feeStatus === "paid" ? "Mark Unpaid" : "Mark Paid";
    fee.className = "action-btn status-btn";
    fee.addEventListener("click", () => changeFeeStatus(student));

    const resetPin = document.createElement("button");
    resetPin.textContent = "Reset PIN";
    resetPin.className = "action-btn edit-btn";
    resetPin.addEventListener("click", () => resetStudentPin(student));

    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.className = "action-btn status-btn";
    remove.addEventListener("click", () => deleteStudent(student));

    actions.append(edit, fee, resetPin, remove);

    tr.appendChild(actions);
    studentList.appendChild(tr);
  });
}


// REGISTER STUDENT THROUGH SECURE BACKEND
form.addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser || !adminVerified) {
    showMessage(
      formMessage,
      "Administrator verification is still pending.",
      true
    );
    return;
  }

  const admissionNumber =
    document.getElementById("admissionNumber").value.trim();

  const studentName =
    document.getElementById("studentName").value.trim();

  const className =
    document.getElementById("className").value;

  const feeStatus =
    document.getElementById("feeStatus").value;

  if (!admissionNumber || !studentName || !className) {
    showMessage(
      formMessage,
      "Complete all required fields.",
      true
    );
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Registering...";

  try {
    const result = await registerStudentFunction({
      admissionNumber,
      studentName,
      className,
      feeStatus
    });

    const data = result.data;

    form.reset();

    await loadStudents();

    showMessage(
      formMessage,
      "Student registered successfully. Their PIN is displayed below."
    );

    // The generated PIN is shown once.
    alert(
      "TOPIS STUDENT REGISTRATION SUCCESSFUL\n\n" +
      "Student: " + data.displayName + "\n" +
      "Admission Number: " + data.admissionNumber + "\n" +
      "Class: " + data.className + "\n\n" +
      "STUDENT PIN: " + data.pin + "\n\n" +
      "Give this PIN privately to the student. " +
      "It will not be displayed again."
    );

  } catch (error) {
    console.error("REGISTRATION ERROR:", error);

    const message =
      error.code === "functions/already-exists"
        ? "This admission number is already registered."
        : error.message || "Student registration failed.";

    showMessage(formMessage, message, true);

  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Register Student";
  }
});


// RESET STUDENT PIN
async function resetStudentPin(student) {
  if (!currentUser || !adminVerified) return;

  const confirmed = confirm(
    "Generate a new PIN for " +
    student.displayName +
    "?\n\nTheir previous PIN will stop working."
  );

  if (!confirmed) return;

  try {
    showMessage(listMessage, "Generating new PIN...");

    const result = await resetStudentPinFunction({
      studentId: student.id
    });

    const data = result.data;

    alert(
      "STUDENT PIN RESET SUCCESSFUL\n\n" +
      "Student: " + student.displayName + "\n" +
      "Admission Number: " + data.admissionNumber + "\n\n" +
      "NEW PIN: " + data.pin + "\n\n" +
      "Give this PIN privately to the student."
    );

    showMessage(listMessage, "Student PIN reset successfully.");

  } catch (error) {
    console.error("PIN RESET ERROR:", error);

    showMessage(
      listMessage,
      error.message || "Unable to reset PIN.",
      true
    );
  }
}


// EDIT STUDENT
async function editStudent(student) {
  const newName = prompt(
    "Enter student's full name:",
    student.displayName || ""
  );

  if (newName === null) return;

  const cleanName = newName.trim().replace(/\s+/g, " ");

  if (!cleanName) {
    alert("Student name cannot be empty.");
    return;
  }

  const allowedClasses = [
    "Pry 4", "Pry 5", "Pry 6",
    "JSS 1", "JSS 2", "JSS 3",
    "SSS 1", "SSS 2", "SSS 3"
  ];

  const newClass = prompt(
    "Enter student's class:\n" + allowedClasses.join(", "),
    student.className || ""
  );

  if (newClass === null) return;

  if (!allowedClasses.includes(newClass.trim())) {
    alert("Enter a valid class.");
    return;
  }

  try {
    await updateDoc(
      doc(db, "students", student.id),
      {
        displayName: cleanName,
        normalizedName: normalizeName(cleanName),
        className: newClass.trim()
      }
    );

    showMessage(listMessage, "Student details updated.");

    await loadStudents();

  } catch (error) {
    showMessage(listMessage, error.message, true);
  }
}


// CHANGE FEE STATUS
async function changeFeeStatus(student) {
  const newStatus =
    student.feeStatus === "paid" ? "unpaid" : "paid";

  if (!confirm(
    `Change ${student.displayName}'s fee status to ${newStatus}?`
  )) {
    return;
  }

  try {
    await updateDoc(
      doc(db, "students", student.id),
      {feeStatus: newStatus}
    );

    showMessage(listMessage, "Fee status updated.");

    await loadStudents();

  } catch (error) {
    showMessage(listMessage, error.message, true);
  }
}


// DELETE STUDENT
async function deleteStudent(student) {
  if (!confirm(
    `Permanently delete ${student.displayName}?`
  )) {
    return;
  }

  try {
    await deleteDoc(
      doc(db, "students", student.id)
    );

    showMessage(
      listMessage,
      "Student record deleted. Ask the administrator to check the associated credential record."
    );

    await loadStudents();

  } catch (error) {
    showMessage(listMessage, error.message, true);
  }
}


// SEARCH
searchInput.addEventListener("input", renderStudents);


// ADMIN AUTHENTICATION
onAuthStateChanged(auth, async user => {
  adminVerified = false;
  currentUser = null;

  if (!user) {
    showMessage(
      listMessage,
      "No signed-in administrator found. Please sign in through the admin page.",
      true
    );

    studentList.innerHTML =
      '<tr><td colspan="6">Administrator sign-in required.</td></tr>';

    return;
  }

  try {
    await verifyAdmin(user);

  } catch (error) {
    console.error("ADMIN VERIFICATION ERROR:", error);

    showMessage(listMessage, error.message, true);

    studentList.innerHTML =
      '<tr><td colspan="6">Administrator verification failed.</td></tr>';
  }
});

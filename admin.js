
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  setPersistence,
  browserLocalPersistence,
  connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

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

// Connect to local emulators only on localhost.
if (
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1"
) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  console.log("TOPIS: Connected to local Firebase emulators.");
}

const loginForm = document.getElementById("adminLoginForm");
const emailInput = document.getElementById("adminUsername");
const passwordInput = document.getElementById("adminPassword");
const status = document.getElementById("adminStatus");
const loginButton = document.getElementById("adminLoginButton");
const forgotButton = document.getElementById("forgotPasswordButton");

function showStatus(message, color = "#b42318") {
  status.textContent = message;
  status.style.color = color;
}

forgotButton.addEventListener("click", async () => {
  const email = emailInput.value.trim();

  if (!email) {
    showStatus("Enter your administrator email first.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showStatus("Reset email sent. Check your inbox.", "green");
  } catch (error) {
    console.error("PASSWORD RESET ERROR:", error);
    showStatus("Password reset failed: " + error.code);
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  loginButton.disabled = true;
  loginButton.textContent = "Signing in...";
  showStatus("Checking administrator account...", "#68718c");

  try {
    await setPersistence(auth, browserLocalPersistence);

    const credential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    const user = credential.user;

    console.log("LOGIN UID:", user.uid);

    showStatus("Checking administrator permissions...", "#68718c");

    const adminRef = doc(db, "admins", user.uid);
    const adminSnapshot = await getDoc(adminRef);

    if (!adminSnapshot.exists()) {
      await signOut(auth);
      showStatus("Login succeeded, but the admin record is missing.");
      return;
    }

    if (adminSnapshot.data().active !== true) {
      await signOut(auth);
      showStatus("This administrator account is inactive.");
      return;
    }

    showStatus("Login successful. Opening dashboard...", "green");
    window.location.replace("admin-dashboard.html");

  } catch (error) {
    console.error("ADMIN LOGIN ERROR:", error);

    const messages = {
      "auth/invalid-credential": "Incorrect email or password.",
      "auth/user-not-found": "No account exists with this email.",
      "auth/wrong-password": "Incorrect password.",
      "auth/invalid-email": "Enter a valid email address.",
      "auth/too-many-requests": "Too many attempts. Try again later.",
      "auth/network-request-failed": "Network error. Check your connection.",
      "permission-denied": "Firestore denied access to the admin record."
    };

    showStatus(messages[error.code] || "Login error: " + error.code);

  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Sign In →";
  }
});

console.log("TOPIS administrator login initialized.");

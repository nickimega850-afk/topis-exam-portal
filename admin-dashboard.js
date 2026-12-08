import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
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

// Connect to local emulators when testing on localhost
if (
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1"
) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);

  console.log("TOPIS: Connected to local Firebase emulators.");
}

const status = document.getElementById("dashboardStatus");
const logoutButton = document.getElementById("logoutButton");

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;

  try {
    await signOut(auth);
    window.location.replace("admin.html");
  } catch (error) {
    console.error("LOGOUT ERROR:", error);
    status.textContent = "Logout failed: " + error.message;
    logoutButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  console.log("DASHBOARD AUTH CHECK:", user ? user.uid : "NO USER");

  if (!user) {
    window.location.replace("admin.html");
    return;
  }
 
 try {
    status.textContent = "Verifying administrator access...";

    const adminRef = doc(db, "admins", user.uid);
    const adminSnap = await getDoc(adminRef);

    if (!adminSnap.exists() || adminSnap.data().active !== true) {
      await signOut(auth);
      window.location.replace("admin.html");
      return;
    }

    status.textContent =
      "Administrator verified. Welcome to your dashboard!";

    console.log("TOPIS ADMIN DASHBOARD READY");

  } catch (error) {
    console.error("DASHBOARD ERROR:", error);
    status.textContent =
      "Unable to verify administrator: " + error.message;
  }
});

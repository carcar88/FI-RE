import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import {
  getAuth,
  connectAuthEmulator,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  connectFirestoreEmulator,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB_MDw52DIgRxOVPNsfW58Cm7roEIeAMJU",
  authDomain: "fire-478613.firebaseapp.com",
  projectId: "fire-478613",
  storageBucket: "fire-478613.firebasestorage.app",
  messagingSenderId: "259886297932",
  appId: "1:259886297932:web:920fe74f5df7e0180955e9",
  measurementId: "G-0RQT0C3K7R",
};

const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app, "firedata");
// connectFirestoreEmulator(db, "127.0.0.1", 8080);

// if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
//   console.log("Connecting to Firebase Emulators...");
//   // Connect to Firestore Emulator
//   connectFirestoreEmulator(db, "127.0.0.1", 8080);
//   // Connect to Auth Emulator
//   connectAuthEmulator(auth, "http://127.0.0.1:9099");
// }

// Export your initialized services so other parts of your app can use them
export { app, analytics, auth, db };

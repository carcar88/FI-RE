// js/nameAllergy.js

// Import specific Firebase functions needed for this page
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Import the initialized auth and db instances from your central file
import { app, auth, db } from "./firebase-init.js";

// IMPORT THE CACHE CLEARING FUNCTION
import { clearRecommendationCache } from "./main_service.js";

// Get references to HTML elements
// 1. Handle Checkbox "Tidak Ada"
const noAllergyCheckbox = document.getElementById("no-allergy");
const otherAllergies = document.querySelectorAll(".allergy-item");

noAllergyCheckbox.addEventListener("change", function () {
  if (this.checked) {
    // Jika "Tidak ada" dicentang, uncheck yang lain
    otherAllergies.forEach((cb) => (cb.checked = false));
  }
});

// Jika user mencentang alergi lain, uncheck "Tidak ada"
otherAllergies.forEach((cb) => {
  cb.addEventListener("change", function () {
    if (this.checked) {
      noAllergyCheckbox.checked = false;
    }
  });
});

// 2. Handle Submit Form
const allergyForm = document.getElementById("allergyForm");
const submitBtn = document.getElementById("submit-button");

allergyForm.addEventListener("submit", async (e) => {
  e.preventDefault(); // Mencegah reload halaman

  // Ambil Data dari Input
  const title = document.getElementById("title").value;
  const name = document.getElementById("name").value;

  // Ambil Alergi yang dicentang
  const selectedAllergies = [];
  document
    .querySelectorAll('input[name="allergy"]:checked')
    .forEach((checkbox) => {
      selectedAllergies.push(checkbox.value);
    });

  // Validasi sederhana
  if (!name) {
    alert("Mohon isi nama Anda.");
    return;
  }

  // UI Feedback (Loading)
  submitBtn.disabled = true;
  submitBtn.textContent = "Memproses...";

  try {
    // A. Sign In Anonymously (Login Tanpa Password)
    // Ini membuat User ID (uid) unik untuk user ini
    const userCredential = await signInAnonymously(auth);
    const user = userCredential.user;
    console.log("User signed in:", user.uid);

    // B. Simpan Data ke Firestore

    // cari data yang dihindari klo alerginya itu
    // read data allergen
    let hindari = [];

    // kalau dia pilih tidak-ada skip
    if (!selectedAllergies.includes("tidak-ada")) {
      for (const allergyID of selectedAllergies) {
        console.log("Fetching data for:", allergyID);

        // 1. Get the Reference
        const allergy_doc = doc(db, "allergies", allergyID);

        // 2. WAIT for the data
        const allergy_snap = await getDoc(allergy_doc);

        // 3. Check if the document actually exists
        if (allergy_snap.exists()) {
          // 4. Extract the data object
          const data = allergy_snap.data();

          // 5. Now you can access the field safely
          if (data.hindari) {
            hindari.push(data.hindari);
            console.log(`Added ${data.hindari} to list.`);
          }
        } else {
          console.warn(`Document not found for allergy: ${allergyID}`);
        }
      }
    }

    // Flatten array in case of nested arrays from Firestore
    hindari = hindari.flat(Infinity);

    await setDoc(doc(db, "users", user.uid), {
      displayName: name,
      title: title,
      allergies: selectedAllergies,
      createdAt: serverTimestamp(), // Waktu server
      isOnboarded: true,
      hindari: hindari,
    });

    // --- CRITICAL: CLEAR CACHE ---
    // The user has just set new allergies. We must clear the cache so
    // the dashboard calculates fresh recommendations excluding these ingredients.
    clearRecommendationCache();
    // -----------------------------

    // C. Sukses & Redirect
    window.location.href = "dashboard.html";
  } catch (error) {
    console.error("Error adding document: ", error);
    const errorCode = error.code;
    const errorMessage = error.message;
    alert("Terjadi kesalahan: " + errorMessage);

    // Reset tombol
    submitBtn.disabled = false;
    submitBtn.textContent = "Selanjutnya";
  }
});

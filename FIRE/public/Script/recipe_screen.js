import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./firebase-init.js";

// --- STATE VARIABLES ---
let currentRecipeData = null;
let currentRecipeId = null;
let userPantrySet = new Set(); // Akan berisi string format snake_case (contoh: "bawang_merah")

// Helper: Mengubah "Bawang Merah" atau "bawang merah" menjadi "bawang_merah"
// Digunakan untuk mencocokkan ID dokumen Firestore (Ingredients & Pantry)
function toSnakeCase(str) {
  if (!str) return "";
  return str.toLowerCase().trim().replace(/\s+/g, "_");
}

// Helper: Title Case untuk tampilan UI ("bawang merah" -> "Bawang Merah")
function titleCase(str) {
  if (!str) return "";
  return str
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

document.addEventListener("DOMContentLoaded", () => {
  // 1. Ambil ID dari URL
  const params = new URLSearchParams(window.location.search);
  currentRecipeId = params.get("id") || params.get("recipe");

  if (!currentRecipeId) {
    alert("Resep tidak ditemukan.");
    window.history.back();
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      window.location.href = "../html/login.html";
      return;
    }

    try {
      await loadPantry(user);
      await loadRecipeDetails(currentRecipeId, user);
    } catch (error) {
      console.error("Error loading page:", error);
    }
  });

  // Setup Bookmark Listener
  const bookmarkBtn = document.getElementById("bookmarkBtn");
  if (bookmarkBtn) {
    bookmarkBtn.addEventListener("click", () => toggleBookmark());
  }
});

// --- LOAD PANTRY ---
async function loadPantry(user) {
  userPantrySet = new Set();
  const pantryRef = collection(db, "users", user.uid, "avail_ing");
  const pantrySnap = await getDocs(pantryRef);

  pantrySnap.forEach((doc) => {
    // Sesuai deskripsi: Nama dokumen adalah nama bahan (huruf kecil dengan _)
    // Contoh ID dokumen: "bawang_merah"
    // Kita simpan ID-nya langsung ke Set untuk pencarian cepat (O(1))
    if (doc.id) {
      userPantrySet.add(doc.id);
    }
  });
}

// --- LOAD RECIPE DETAILS ---
async function loadRecipeDetails(docId, user) {
  const recipeRef = doc(db, "recipes", docId);
  const recipeSnap = await getDoc(recipeRef);

  if (!recipeSnap.exists()) {
    document.querySelector(".container").innerHTML =
      "<p style='text-align:center; padding:20px;'>Resep tidak ditemukan di database.</p>";
    return;
  }

  currentRecipeData = recipeSnap.data();

  // Render UI Elements
  renderHeader(currentRecipeData);
  renderIngredients(currentRecipeData);
  renderSteps(currentRecipeData);
  checkBookmarkStatus(docId, user);
}

// --- FUNGSI FETCH GAMBAR BAHAN ---
async function fetchIngredientImage(ingredientNameFromRecipe) {
  // Input: "bawang merah" (dari resep)
  // Target ID: "bawang_merah" (di collection ingredients)

  const docId = toSnakeCase(ingredientNameFromRecipe);

  // 1. Cek cache session dulu
  const cacheKey = `ing_img_${docId}`;
  const cachedUrl = sessionStorage.getItem(cacheKey);
  if (cachedUrl) return cachedUrl;

  try {
    const docRef = doc(db, "ingredients", docId);
    const snap = await getDoc(docRef);

    if (snap.exists()) {
      const data = snap.data();
      if (data.url_gambar) {
        // Simpan ke cache
        sessionStorage.setItem(cacheKey, data.url_gambar);
        return data.url_gambar;
      }
    } else {
      console.warn(`Gambar bahan tidak ditemukan untuk ID: ${docId}`);
    }
  } catch (e) {
    console.warn(`Gagal load gambar untuk ${docId}`, e);
  }

  return null;
}

// --- RENDER FUNCTIONS ---

function renderHeader(recipe) {
  const titleEl = document.getElementById("recipeTitle");
  const imgEl = document.getElementById("recipeImage");

  titleEl.textContent = titleCase(recipe.nama_resep);
  document.title = titleCase(recipe.nama_resep);

  if (recipe.url_gambar) {
    imgEl.src = recipe.url_gambar;
  }
}

function renderIngredients(recipe) {
  const listContainer = document.getElementById("ingredientsList");
  listContainer.innerHTML = "";

  // Data dari resep: nama_bahan ("bawang merah"), jumlah, catatan
  const names = recipe.nama_bahan || [];
  const amounts = recipe.jumlah || [];
  const notes = recipe.catatan || [];

  let matchCount = 0;
  const totalNeeded = names.length;

  names.forEach((name, index) => {
    const amount = amounts[index] || "";
    const note = notes[index] ? `${notes[index]}` : "";

    // 1. Konversi nama bahan dari resep ("bawang merah") ke format ID ("bawang_merah")
    // agar bisa dicocokkan dengan data di userPantrySet
    const ingredientId = toSnakeCase(name);

    // 2. Cek ketersediaan
    const isAvailable = userPantrySet.has(ingredientId);
    if (isAvailable) matchCount++;

    const itemDiv = document.createElement("div");
    itemDiv.className = "ingredient-item";
    if (!isAvailable) itemDiv.classList.add("out-of-stock-bg");

    const imgId = `ing-img-${index}`;
    // Placeholder sementara sebelum gambar asli dimuat
    const defaultPlaceholder = "../Assets/placeholder.svg";

    // --- BAGIAN DISPLAY UI ---
    // Gunakan titleCase(name) agar tampilan jadi "Bawang Merah" (enak dibaca)
    itemDiv.innerHTML = `
            <img src="${defaultPlaceholder}" id="${imgId}" alt="${name}" class="ingredient-icon">
            <div class="ingredient-details">
                <div class="ingredient-name">${titleCase(name)}</div>
                <div class="ingredient-amount">${amount} ${note}</div>
            </div>
            <div class="stock-status ${
              isAvailable ? "in-stock" : "out-of-stock"
            }">
                ${isAvailable ? "Ada di stok" : "Tidak ada di stok"}
            </div>
        `;

    listContainer.appendChild(itemDiv);

    // 3. Ambil gambar berdasarkan nama asli ("bawang merah")
    // Fungsi fetchIngredientImage akan mengurus konversi ke snake_case ("bawang_merah")
    fetchIngredientImage(name).then((realUrl) => {
      if (realUrl) {
        const imgEl = document.getElementById(imgId);
        if (imgEl) imgEl.src = realUrl;
      }
    });
  });

  updateOverallStatus(matchCount, totalNeeded);
}

function renderSteps(recipe) {
  const container = document.getElementById("instructionsContainer");
  container.innerHTML = "";

  const rawSteps = recipe.langkah || "";
  const steps = rawSteps
    .split("--")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (steps.length === 0) {
    container.innerHTML =
      "<p style='text-align:center;'>Belum ada data langkah pembuatan.</p>";
    return;
  }

  steps.forEach((step, index) => {
    const stepBox = document.createElement("div");
    stepBox.className = "step-box";
    stepBox.innerHTML = `
            <div class="step-number">${index + 1}</div>
            <div class="step-text">${step}</div>
        `;
    container.appendChild(stepBox);
  });
}

function updateOverallStatus(matchCount, totalNeeded) {
  const statusEl = document.getElementById("overallStatus");

  statusEl.classList.remove("lengkap", "kurang", "kosong");
  statusEl.innerHTML = "";

  let text = "";
  let icon = "";
  let className = "";

  if (totalNeeded > 0 && matchCount === totalNeeded) {
    text = "Bahan lengkap";
    icon = "../Assets/Checkmark Ijo.png";
    className = "lengkap";
  } else if (matchCount > 0) {
    text = "Ada beberapa bahan";
    icon = "../Assets/Checkmark Kuning.png";
    className = "kurang";
  } else {
    text = "Tidak ada bahan";
    icon = "../Assets/Checkmark Merah.png";
    className = "kosong";
  }

  statusEl.classList.add(className);
  statusEl.innerHTML = `<img src="${icon}" class="info-icon"> ${text}`;

  currentRecipeData.computedStatus = {
    text: text,
    icon: icon,
    class: className,
  };
}

// --- BOOKMARK LOGIC ---

async function checkBookmarkStatus(docId, user) {
  const bookmarkBtn = document.getElementById("bookmarkBtn");
  try {
    const favRef = doc(db, "users", user.uid, "favorit", docId);
    const favSnap = await getDoc(favRef);

    if (favSnap.exists()) {
      bookmarkBtn.src = "../Assets/Bookmark.png";
      bookmarkBtn.dataset.bookmarked = "true";
    } else {
      bookmarkBtn.src = "../Assets/Unsave Bookmark.png";
      bookmarkBtn.dataset.bookmarked = "false";
    }
  } catch (e) {
    console.error("Error checking bookmark:", e);
  }
}

async function toggleBookmark() {
  const user = auth.currentUser;
  if (!user || !currentRecipeId || !currentRecipeData) return;

  const bookmarkBtn = document.getElementById("bookmarkBtn");
  const isBookmarked = bookmarkBtn.dataset.bookmarked === "true";
  const favRef = doc(db, "users", user.uid, "favorit", currentRecipeId);

  try {
    if (isBookmarked) {
      await deleteDoc(favRef);
      bookmarkBtn.src = "../Assets/Unsave Bookmark.png";
      bookmarkBtn.dataset.bookmarked = "false";
    } else {
      // ... di dalam toggleBookmark ...

      // 1. Bersihkan data dari undefined
      const cleanData = JSON.parse(JSON.stringify(currentRecipeData));

      const dataToSave = {
        ...cleanData, // Gunakan data yang sudah bersih
        recipeId: currentRecipeId,
        statusText: currentRecipeData.computedStatus?.text || "Cek stok",
        statusIcon:
          currentRecipeData.computedStatus?.icon ||
          "../Assets/Checkmark Kuning.png",
        statusClass: currentRecipeData.computedStatus?.class || "kurang",
        addedAt: new Date().toISOString(), // Ubah Date ke String agar aman
      };

      // Hapus properti computedStatus (karena ini objek custom JS, bukan data murni)
      delete dataToSave.computedStatus;

      console.log("Data yang akan dikirim:", dataToSave); // <--- CEK INI DI CONSOLE

      // await setDoc(favRef, dataToSave);

      await setDoc(favRef, dataToSave);
      bookmarkBtn.src = "../Assets/Bookmark.png";
      bookmarkBtn.dataset.bookmarked = "true";
    }

    bookmarkBtn.style.transform = "scale(0.8)";
    setTimeout(() => {
      bookmarkBtn.style.transform = "scale(1)";
    }, 150);
  } catch (e) {
    console.error("Error toggling bookmark:", e);
    alert("Gagal menyimpan bookmark.");
  }
}

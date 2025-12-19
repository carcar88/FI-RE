import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  getDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./firebase-init.js";

// ======================================================
// 1. GLOBAL: TOGGLE BOOKMARK (Used on Dashboard/Search)
// ======================================================
window.toggleFavorite = async function (
  icon,
  recipeId,
  title,
  image,
  statusIcon,
  statusText,
  statusClass
) {
  const user = auth.currentUser;

  if (!user) {
    alert("Silakan login untuk menyimpan resep.");
    return;
  }

  // Determine if we are adding or removing based on the current icon
  const isBookmarked =
    icon.src.includes("Bookmark.png") && !icon.src.includes("Unsave");

  // Reference: users -> uid -> favorit -> recipeId
  const targetRef = doc(db, "users", user.uid, "favorit", recipeId);

  try {
    if (isBookmarked) {
      // --- REMOVE ---
      await deleteDoc(targetRef);
      icon.src = "../Assets/Unsave Bookmark.png";
      console.log(`Removed ${title} from favorites.`);
    } else {
      // --- ADD ---
      // 1. Fetch original data to save a copy
      const originalRecipeRef = doc(db, "recipes", recipeId);
      const originalSnap = await getDoc(originalRecipeRef);

      if (!originalSnap.exists()) {
        alert("Resep asli tidak ditemukan.");
        return;
      }

      const originalData = originalSnap.data();

      // 2. Save copy with current status (Green/Yellow/Red)
      const dataToSave = {
        ...originalData,
        recipeId: recipeId,
        statusIcon: statusIcon,
        statusText: statusText,
        statusClass: statusClass,
        addedAt: new Date(),
      };

      await setDoc(targetRef, dataToSave);
      icon.src = "../Assets/Bookmark.png";
      console.log(`Copied ${title} to favorites.`);
    }
  } catch (error) {
    console.error("Error toggling favorite:", error);
    alert("Gagal mengubah status bookmark.");
  }
};

// ======================================================
// 2. FAVORITES PAGE: REMOVE ITEM (With Animation)
// ======================================================
window.toggleFavoriteFromFavorites = async function (icon, recipeId) {
  const user = auth.currentUser;
  if (!user) return;

  try {
    // Delete from Firestore
    await deleteDoc(doc(db, "users", user.uid, "favorit", recipeId));

    // Animate removal from HTML
    const recipeItem = document.getElementById(`recipe-${recipeId}`);
    if (recipeItem) {
      recipeItem.style.transition = "all 0.3s ease";
      recipeItem.style.opacity = "0";
      recipeItem.style.transform = "translateX(-100%)";

      setTimeout(() => {
        recipeItem.remove();
        // Check if list is empty
        const list = document.getElementById("favorites-list");
        if (list && list.children.length === 0) {
          list.innerHTML =
            '<p style="text-align:center; margin-top:20px; color: gray;">Belum ada resep favorit.</p>';
          // Also hide the "No results" message if it was visible
          const noResultMsg = document.getElementById("fav-no-result");
          if (noResultMsg) noResultMsg.style.display = "none";
        }
      }, 300);
    }
  } catch (error) {
    console.error("Error removing favorite:", error);
  }
};

// ======================================================
// 3. FAVORITES PAGE: LOAD & RENDER LIST
// ======================================================
async function loadFavorites() {
  const favoritesList = document.getElementById("favorites-list");
  if (!favoritesList) return; // Stop if not on Favorites page

  const user = auth.currentUser;
  if (!user) {
    favoritesList.innerHTML =
      '<p style="text-align:center;">Silakan login.</p>';
    return;
  }

  favoritesList.innerHTML =
    '<p style="text-align:center; color:gray;">Memuat resep favorit...</p>';

  try {
    const querySnapshot = await getDocs(
      collection(db, "users", user.uid, "favorit")
    );
    const recipes = [];

    querySnapshot.forEach((doc) => {
      // Handle legacy data where ID might not be in the field
      const data = doc.data();
      recipes.push({ ...data, id: doc.id });
    });

    if (recipes.length === 0) {
      favoritesList.innerHTML =
        '<p style="text-align:center; margin-top:20px; color: gray;">Belum ada resep favorit.</p>';
      return;
    }

    // Sort: Green (lengkap) -> Yellow (kurang) -> Red (kosong)
    const priority = { lengkap: 1, kurang: 2, kosong: 3 };
    recipes.sort((a, b) => {
      const aPriority = priority[a.statusClass] || 99;
      const bPriority = priority[b.statusClass] || 99;
      return aPriority - bPriority;
    });

    favoritesList.innerHTML = ""; // Clear loading text

    recipes.forEach((recipe) => {
      addFavoriteItem(favoritesList, recipe, recipe.recipeId || recipe.id);
    });

    // Re-run search init in case user typed before load finished
    initFavoriteSearch();
  } catch (error) {
    console.error("Error loading favorites:", error);
    favoritesList.innerHTML =
      '<p style="text-align:center; color:red;">Gagal memuat data.</p>';
  }
}

function addFavoriteItem(container, recipe, recipeId) {
  const item = document.createElement("div");
  item.className = "recipe-item";
  item.id = `recipe-${recipeId}`;

  const title = recipe.nama_resep || recipe.title || "Tanpa Judul";

  // Fix Image Paths
  let image = recipe.url_gambar || recipe.image || "../Assets/placeholder.svg";
  if (!image.startsWith("..") && !image.startsWith("http")) {
    image = `../${image}`;
  }

  // Fix Status Icon Paths
  let statusIcon = recipe.statusIcon || "../Assets/Checkmark Merah.png";
  if (!statusIcon.startsWith("..")) statusIcon = `../${statusIcon}`;

  item.innerHTML = `
        <img src="${image}" alt="${title}" class="recipe-image">
        <div class="recipe-content">
            <div class="recipe-header">
                <h3 class="recipe-title">${title}</h3>
                <img 
                    src="../Assets/Bookmark.png" 
                    alt="Bookmark" 
                    class="bookmark-icon" 
                    onclick="toggleFavoriteFromFavorites(this, '${recipeId}')"
                    id="bookmark-${recipeId}"
                >
            </div>
            <div class="recipe-footer">
                <div class="recipe-status ${recipe.statusClass}">
                    <img src="${statusIcon}" alt="Checkmark" class="check-icon">
                    ${recipe.statusText}
                </div>
                <img src="../Assets/Next Arrow.png" alt="Arrow" class="arrow-icon" onclick="goToRecipeDetail('${recipeId}')">
            </div>
        </div>
    `;
  container.appendChild(item);
}

// ======================================================
// 4. FAVORITES PAGE: SEARCH / FILTER LOGIC
// ======================================================
function initFavoriteSearch() {
  // 1. Check if we are on the favorites page
  const favoritesList = document.getElementById("favorites-list");
  if (!favoritesList) return;

  // 2. Target the EXISTING search input
  const searchInput = document.querySelector(".search-input");

  if (!searchInput) {
    // If user forgot to add the input to HTML
    return;
  }

  // 3. Remove old listeners to prevent stacking (Clone trick)
  const newInput = searchInput.cloneNode(true);
  searchInput.parentNode.replaceChild(newInput, searchInput);

  // 4. Attach Listener
  newInput.addEventListener("input", (e) => {
    const term = e.target.value.toLowerCase().trim();
    const items = document.querySelectorAll("#favorites-list .recipe-item");
    let hasResult = false;

    // Filter Logic
    items.forEach((item) => {
      const titleEl = item.querySelector(".recipe-title");
      if (titleEl) {
        const title = titleEl.textContent.toLowerCase();
        if (title.includes(term)) {
          item.style.display = "flex";
          hasResult = true;
        } else {
          item.style.display = "none";
        }
      }
    });

    // Handle "No Results" Message
    const noResultId = "fav-no-result";
    let noResultMsg = document.getElementById(noResultId);

    if (!hasResult && items.length > 0) {
      if (!noResultMsg) {
        noResultMsg = document.createElement("p");
        noResultMsg.id = noResultId;
        noResultMsg.style.textAlign = "center";
        noResultMsg.style.color = "gray";
        noResultMsg.style.marginTop = "20px";
        noResultMsg.textContent = `Tidak ada resep favorit dengan nama "${term}"`;
        favoritesList.appendChild(noResultMsg);
      } else {
        noResultMsg.textContent = `Tidak ada resep favorit dengan nama "${term}"`;
        noResultMsg.style.display = "block";
      }
    } else {
      if (noResultMsg) noResultMsg.style.display = "none";
    }
  });
}

// ======================================================
// 5. GLOBAL: CHECK BOOKMARK STATUS (For Dashboard etc)
// ======================================================
async function loadBookmarkStatus() {
  const bookmarks = document.querySelectorAll(".bookmark-icon");
  if (bookmarks.length === 0) return;

  const user = auth.currentUser;
  if (!user) return;

  try {
    const querySnapshot = await getDocs(
      collection(db, "users", user.uid, "favorit")
    );
    const favoritedIds = new Set();
    querySnapshot.forEach((doc) => favoritedIds.add(doc.id));

    bookmarks.forEach((icon) => {
      const domId = icon.id;
      // Extract ID from "bookmark-123xyz"
      const recipeId = domId.replace("bookmark-", "");
      if (favoritedIds.has(recipeId)) {
        icon.src = "../Assets/Bookmark.png";
      } else {
        icon.src = "../Assets/Unsave Bookmark.png";
      }
    });
  } catch (error) {
    console.error("Error verifying bookmarks:", error);
  }
}

// ======================================================
// 6. NAVIGATION HELPERS
// ======================================================
window.goToRecipeDetail = function (docId) {
  window.location.href = `recipe_screen.html?id=${docId}`;
};

window.goBack = function () {
  window.history.back();
};

// ======================================================
// 7. INITIALIZATION
// ======================================================
document.addEventListener("DOMContentLoaded", function () {
  // Try to init search immediately (in case input exists)
  initFavoriteSearch();

  onAuthStateChanged(auth, (user) => {
    if (user) {
      // 1. Update icons on whatever page we are on
      loadBookmarkStatus();
      // 2. Load the list if we are on the Favorites page
      loadFavorites();
    } else {
      const favoritesList = document.getElementById("favorites-list");
      if (favoritesList)
        favoritesList.innerHTML =
          '<p style="text-align:center;">Silakan login.</p>';
    }
  });
});

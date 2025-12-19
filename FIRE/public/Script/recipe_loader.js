import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  getDocs,
  query,
  limit,
  startAfter,
  where,
  orderBy,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./firebase-init.js";

// --- STATE VARIABLES ---
let lastVisible = null;
let userPantrySet = new Set();
let userFavoritesSet = new Set();
let currentSearchTerm = ""; // <--- NEW: Track what user is searching
const RECIPES_PER_PAGE = 20;
let isFetching = false;

// Helper to clean text for comparison
function normalize(str) {
  return str ? str.toLowerCase().trim() : "";
}

// Helper for Title Case (Since Firestore is Case Sensitive)
function toTitleCase(str) {
  return str.replace(/\w\S*/g, function (txt) {
    return txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase();
  });
}

// --- NEW: Global Search Function ---
// Called by search.js when user types
window.performRecipeSearch = (term) => {
  currentSearchTerm = term;
  lastVisible = null; // Reset pagination for new results

  const container = document.querySelector(".recipe-list");

  // Clear current list but keep the structure
  // We remove all recipe-items but keep the load more button container
  const items = container.querySelectorAll(".recipe-item");
  items.forEach((item) => item.remove());

  const loadMoreContainer = document.getElementById("loadMoreContainer");
  if (loadMoreContainer) loadMoreContainer.style.display = "none";

  // Add a temporary loading message
  const loadingMsg = document.createElement("p");
  loadingMsg.id = "temp-loading-msg";
  loadingMsg.style.textAlign = "center";
  loadingMsg.style.color = "gray";
  loadingMsg.style.marginTop = "20px";
  loadingMsg.textContent = term ? `Mencari "${term}"...` : "Memuat resep...";

  if (loadMoreContainer) {
    container.insertBefore(loadingMsg, loadMoreContainer);
  } else {
    container.appendChild(loadingMsg);
  }

  fetchNextBatch(container);
};

document.addEventListener("DOMContentLoaded", () => {
  const recipeListContainer = document.querySelector(".recipe-list");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  // Button Listener
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener("click", () => {
      if (!isFetching) {
        fetchNextBatch(recipeListContainer);
      }
    });
  }

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      recipeListContainer.innerHTML =
        "<p style='text-align:center; margin-top:20px;'>Silakan login untuk melihat resep.</p>";
      return;
    }

    try {
      // 1. Fetch User's Pantry Ingredients
      userPantrySet = new Set();
      const pantryRef = collection(db, "users", user.uid, "avail_ing");
      const pantrySnap = await getDocs(pantryRef);

      pantrySnap.forEach((doc) => {
        const data = doc.data();
        const ingredientName = data.name || data.nama_bahan || "";
        userPantrySet.add(normalize(ingredientName));
      });

      // 2. Fetch User's Favorites
      userFavoritesSet = new Set();
      const favRef = collection(db, "users", user.uid, "favorit");
      const favSnap = await getDocs(favRef);

      favSnap.forEach((doc) => {
        userFavoritesSet.add(doc.id);
      });

      // 3. Initial Fetch
      // This automatically calls fetchNextBatch which removes the "Memuat..." text
      fetchNextBatch(recipeListContainer);
    } catch (error) {
      console.error("Error initializing:", error);
      const loadingText = recipeListContainer.querySelector("p");
      if (loadingText) loadingText.textContent = "Gagal memuat resep.";
    }
  });
});

async function fetchNextBatch(container) {
  if (isFetching) return;
  isFetching = true;

  const loadMoreBtn = document.getElementById("loadMoreBtn");
  const loadMoreContainer = document.getElementById("loadMoreContainer");
  const tempMsg = document.getElementById("temp-loading-msg");

  if (loadMoreBtn) loadMoreBtn.textContent = "Memuat...";

  try {
    const recipesRef = collection(db, "recipes");
    let q;

    if (currentSearchTerm) {
      // --- SEARCH MODE ---
      // We search by "Starts With" logic
      // e.g., Search "Nasi" -> Finds "Nasi Goreng", "Nasi Uduk"
      // Note: This IS case sensitive. We convert user input to Title Case to match likely DB format.
      const searchKey = toTitleCase(currentSearchTerm.trim());
      const endKey = searchKey + "\uf8ff"; // \uf8ff is a very high unicode character

      q = query(
        recipesRef,
        orderBy("nama_resep"), // Required for range filter
        where("nama_resep", ">=", searchKey),
        where("nama_resep", "<=", endKey),
        limit(RECIPES_PER_PAGE)
      );

      // Note: Pagination with search is complex, so we just limit results for now
      // If you need "Next Page" on search, you'd need to track lastVisible specifically for search queries
    } else {
      // --- NORMAL MODE ---
      if (lastVisible) {
        q = query(recipesRef, limit(RECIPES_PER_PAGE), startAfter(lastVisible));
      } else {
        q = query(recipesRef, limit(RECIPES_PER_PAGE));
      }
    }

    const documentSnapshots = await getDocs(q);

    // Cleanup temporary loading message
    if (tempMsg) tempMsg.remove();
    // Also remove the initial static "Memuat..." if it exists
    const staticLoading = container.querySelector("p");
    if (staticLoading && staticLoading.textContent.includes("Memuat"))
      staticLoading.remove();

    // HANDLE EMPTY RESULTS
    if (documentSnapshots.empty) {
      if (loadMoreContainer) loadMoreContainer.style.display = "none";

      if (!lastVisible || currentSearchTerm) {
        // Create a 'no results' message
        const msg = document.createElement("p");
        msg.style.textAlign = "center";
        msg.style.color = "#7f8c8d";
        msg.style.marginTop = "20px";
        msg.textContent = currentSearchTerm
          ? `Tidak ada resep ditemukan dengan nama "${currentSearchTerm}".`
          : "Tidak ada resep ditemukan.";

        // Insert before button container
        if (loadMoreContainer) {
          container.insertBefore(msg, loadMoreContainer);
        } else {
          container.appendChild(msg);
        }
      }
      isFetching = false;
      return;
    }

    // Update cursor (Only for normal mode pagination for now)
    if (!currentSearchTerm) {
      lastVisible = documentSnapshots.docs[documentSnapshots.docs.length - 1];
    }

    // Process Batch
    let processedBatch = [];

    documentSnapshots.forEach((doc) => {
      const recipe = doc.data();
      const ingredientsNeeded = Array.isArray(recipe.nama_bahan)
        ? recipe.nama_bahan
        : [];

      // Logic: Compare ingredients
      let matchCount = 0;
      ingredientsNeeded.forEach((ing) => {
        if (userPantrySet.has(normalize(ing))) matchCount++;
      });

      const totalNeeded = ingredientsNeeded.length;
      let sortScore = 0;

      if (totalNeeded > 0 && matchCount === totalNeeded) {
        sortScore = 2; // Green
      } else if (matchCount > 0) {
        sortScore = 1; // Yellow
      }

      processedBatch.push({
        id: doc.id,
        data: recipe,
        sortScore: sortScore,
      });
    });

    // Sort Batch (High Score First)
    processedBatch.sort((a, b) => b.sortScore - a.sortScore);

    // Render & Append
    processedBatch.forEach((item) => {
      const card = createRecipeCardElement(item);
      if (loadMoreContainer) {
        container.insertBefore(card, loadMoreContainer);
      } else {
        container.appendChild(card);
      }
    });

    // Check Button Visibility
    if (loadMoreContainer && loadMoreBtn) {
      // In search mode, we hide "Load More" after first batch to keep it simple
      if (
        currentSearchTerm ||
        documentSnapshots.docs.length < RECIPES_PER_PAGE
      ) {
        loadMoreContainer.style.display = "none";
      } else {
        loadMoreContainer.style.display = "block";
        loadMoreBtn.textContent = "Lihat lebih banyak";
      }
    }
  } catch (error) {
    console.error("Error fetching batch:", error);
    if (loadMoreBtn) loadMoreBtn.textContent = "Coba Lagi";

    // Show error index link if missing
    if (error.message.includes("requires an index")) {
      console.log(
        "PLEASE CLICK THE LINK IN THE ERROR ABOVE TO CREATE THE INDEX"
      );
    }
  } finally {
    isFetching = false;
  }
}

function createRecipeCardElement(item) {
  const docId = item.id;
  const recipe = item.data;
  const sortScore = item.sortScore;

  const title = recipe.nama_resep || "Tanpa Judul"; // Don't titlecase here, show original
  const image = recipe.url_gambar || "../Assets/placeholder.svg";

  const isBookmarked = userFavoritesSet.has(docId);
  const bookmarkIconSrc = isBookmarked
    ? "../Assets/Bookmark.png"
    : "../Assets/Unsave Bookmark.png";

  let statusClass = "kosong";
  let statusIcon = "../Assets/Checkmark Merah.png";
  let statusText = "Tidak ada bahan";

  if (sortScore === 2) {
    statusClass = "lengkap";
    statusIcon = "../Assets/Checkmark Ijo.png";
    statusText = "Bahan lengkap";
  } else if (sortScore === 1) {
    statusClass = "kurang";
    statusIcon = "../Assets/Checkmark Kuning.png";
    statusText = "Ada beberapa bahan";
  } else if (item.data.nama_bahan && item.data.nama_bahan.length === 0) {
    statusText = "Data bahan kosong";
  }

  const card = document.createElement("div");
  card.className = "recipe-item";
  card.id = `recipe-${docId}`;

  card.innerHTML = `
        <img src="${image}" alt="${title}" class="recipe-image" loading="lazy">
        <div class="recipe-content">
            <div class="recipe-header">
                <h3 class="recipe-title">${title}</h3>
                <img 
                    src="${bookmarkIconSrc}" 
                    alt="Bookmark" 
                    class="bookmark-icon"
                    onclick="toggleFavorite(this, '${docId}', '${title}', '${image}', '${statusIcon}', '${statusText}', '${statusClass}')"
                    id="bookmark-${docId}"
                >
            </div>
            <div class="recipe-footer">
                <div class="recipe-status ${statusClass}">
                    <img src="${statusIcon}" alt="Checkmark" class="check-icon">
                    ${statusText}
                </div>
                <img src="../Assets/Next Arrow.png" alt="Arrow" class="arrow-icon" 
                     onclick="window.location.href='recipe_screen.html?id=${docId}'" 
                     style="cursor: pointer;">
            </div>
        </div>
    `;
  return card;
}

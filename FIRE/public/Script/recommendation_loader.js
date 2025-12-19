import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth } from "./firebase-init.js";
import { getRecommendations } from "./main_service.js"; // <--- Import Service

let allRecommendedList = [];
let renderedCount = 0;
const BATCH_SIZE = 20;

document.addEventListener("DOMContentLoaded", () => {
  const recipeListContainer = document.querySelector(".recipe-list");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener("click", () =>
      renderNextBatch(recipeListContainer)
    );
  }

  onAuthStateChanged(auth, async (user) => {
    if (!user) return; // Handle login UI

    try {
      // CLEAR LOADING TEXT (Use querySelector to keep button safe)
      const loadingText = document.getElementById("loadingText");
      if (loadingText) loadingText.remove();

      // FETCH FROM SERVICE (Cached)
      allRecommendedList = await getRecommendations(user);
      renderedCount = 0;

      if (allRecommendedList.length > 0) {
        // Add Header
        const headerMsg = document.createElement("p");
        headerMsg.textContent = "Rekomendasi untukmu";
        headerMsg.style.cssText =
          "font-size: 14px; color: #7f8c8d; margin: 10px 15px; font-weight: 600;";
        recipeListContainer.prepend(headerMsg);

        renderNextBatch(recipeListContainer);
      } else {
        // Render No Matches UI
        recipeListContainer.innerHTML = `<p style="text-align:center">Tidak ada resep.</p>`;
      }
    } catch (error) {
      console.error(error);
    }
  });
});

function renderNextBatch(container) {
  const loadMoreContainer = document.getElementById("loadMoreContainer");
  const nextBatch = allRecommendedList.slice(
    renderedCount,
    renderedCount + BATCH_SIZE
  );

  nextBatch.forEach((item) => {
    // ... Render Logic (Same as before, just pass 'item') ...
    // Note: item.isBookmarked is already in the object from the service
    renderRecipeCard(item, container, loadMoreContainer);
  });

  renderedCount += nextBatch.length;
  // ... Update Button Visibility ...
  if (loadMoreContainer) {
    if (renderedCount >= allRecommendedList.length) {
      loadMoreContainer.style.display = "none";
    } else {
      loadMoreContainer.style.display = "block";
    }
  }
}

// ... Copy your helper functions (renderRecipeCard, titleCase) here ...
function titleCase(str) {
  if (!str) return "";
  str = str.toLowerCase().split(" ");
  for (var i = 0; i < str.length; i++) {
    str[i] = str[i].charAt(0).toUpperCase() + str[i].slice(1);
  }
  return str.join(" ");
}

function renderRecipeCard(item, container, insertBeforeElement) {
  const docId = item.id;
  const recipe = item.data;
  const title = titleCase(recipe.nama_resep) || "Tanpa Judul";
  const image = recipe.url_gambar || "../Assets/placeholder.svg";
  const isBookmarked = item.isBookmarked; // From Cache
  const bookmarkIconSrc = isBookmarked
    ? "../Assets/Bookmark.png"
    : "../Assets/Unsave Bookmark.png";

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
                    onclick="toggleFavorite(this, '${docId}', '${title}', '${image}', '${item.statusIcon}', '${item.statusText}', '${item.statusClass}')"
                    id="bookmark-${docId}"
                >
            </div>
            <div class="recipe-footer">
                <div class="recipe-status ${item.statusClass}">
                    <img src="${item.statusIcon}" alt="Checkmark" class="check-icon">
                    ${item.statusText}
                </div>
                <img src="../Assets/Next Arrow.png" alt="Arrow" class="arrow-icon" 
                     onclick="window.location.href='recipe_screen.html?id=${docId}'" 
                     style="cursor: pointer;">
            </div>
        </div>
    `;

  if (insertBeforeElement) {
    container.insertBefore(card, insertBeforeElement);
  } else {
    container.appendChild(card);
  }
}

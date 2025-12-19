import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  getDocs,
  query,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./firebase-init.js";
import { getRecommendations } from "./main_service.js";

console.log("1. Dashboard script loaded");

// --- Helper Functions ---
function titleCase(str) {
  if (!str) return "";
  str = str.toLowerCase().split(" ");
  for (var i = 0; i < str.length; i++) {
    str[i] = str[i].charAt(0).toUpperCase() + str[i].slice(1);
  }
  return str.join(" ");
}

// --- NEW FUNCTION: Update Category Counts ---
async function updateCategoryCounts(user) {
  if (!user) return;

  try {
    // 1. Fetch all ingredients from the user's 'avail_ing' subcollection
    const ingredientsRef = collection(db, "users", user.uid, "avail_ing");
    const snapshot = await getDocs(ingredientsRef);

    // 2. Initialize counters for your specific categories
    // Keys must match the 'kategori' string in your database exactly (lowercase usually)
    const counts = {
      sayur: 0,
      buah: 0,
      daging: 0,
      seafood: 0,
      karbohidrat: 0,
      "produk susu": 0, // Handle space in key
      bumbu: 0,
      lainnya: 0,
    };

    // 3. Loop through documents and count
    snapshot.forEach((doc) => {
      const data = doc.data();
      const category = (data.kategori || "lainnya").toLowerCase().trim();

      if (counts.hasOwnProperty(category)) {
        counts[category]++;
      } else {
        // If the category in DB doesn't match standard keys, count as 'lainnya'
        counts["lainnya"]++;
      }
    });

    console.log("Category Counts:", counts);

    // 4. Update the DOM elements
    // We use a helper to safely update text to avoid null errors
    const setSafeText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setSafeText("jumlah-sayur", `${counts.sayur} bahan`);
    setSafeText("jumlah-buah", `${counts.buah} bahan`);
    setSafeText("jumlah-daging", `${counts.daging} bahan`);
    setSafeText("jumlah-seafood", `${counts.seafood} bahan`);
    setSafeText("jumlah-karbohidrat", `${counts.karbohidrat} bahan`);

    // Note: IDs in HTML use dashes, keys use spaces/underscores
    setSafeText("jumlah-produk-susu", `${counts["produk susu"]} bahan`);
    setSafeText("jumlah-bumbu", `${counts.bumbu} bahan`);
    setSafeText("jumlah-lainnya", `${counts.lainnya} bahan`);
  } catch (error) {
    console.error("Error updating category counts:", error);
  }
}

// --- Main Execution ---

document.addEventListener("DOMContentLoaded", () => {
  console.log("2. DOM Content Loaded");
  const recommendationCard = document.querySelector(".recipe-item");

  if (!recommendationCard) {
    console.error("ERROR: Could not find <div class='recipe-item'> in HTML");
    // We don't return here because we still want the category counters to work even if this div is missing
  }

  onAuthStateChanged(auth, async (user) => {
    console.log("3. Auth State Changed. User:", user ? user.uid : "No user");

    if (!user) {
      if (recommendationCard) {
        recommendationCard.innerHTML =
          "<p style='padding:20px; text-align:center'>Silakan login.</p>";
      }
      return;
    }

    // --- EXECUTE TASKS IN PARALLEL ---
    try {
      // 1. Update Category Counters (The new feature)
      updateCategoryCounts(user);

      // 2. Load Recommendations (Existing feature)
      // Only run if the element exists to avoid errors
      if (recommendationCard) {
        console.log("4. Calling getRecommendations service...");
        const allRecommendations = await getRecommendations(user);
        console.log("5. Service returned data:", allRecommendations);

        if (allRecommendations.length > 0) {
          console.log("6. Rendering Best Match");
          renderDashboardRecipe(recommendationCard, allRecommendations[0]);
        } else {
          console.log("6. Rendering No Match");
          renderNoMatch(recommendationCard);
        }
      }
    } catch (error) {
      console.error("CRITICAL DASHBOARD ERROR:", error);
      if (recommendationCard) {
        recommendationCard.innerHTML = `<p style="text-align:center; color:red">Error: ${error.message}</p>`;
      }
    }
  });
});

function renderDashboardRecipe(container, item) {
  const recipe = item.data;
  const docId = item.id;
  const title = titleCase(recipe.nama_resep) || "Tanpa Judul";
  const image = recipe.url_gambar || "../Assets/placeholder.svg";

  const isBookmarked = item.isBookmarked;
  const bookmarkIconSrc = isBookmarked
    ? "../Assets/Bookmark.png"
    : "../Assets/Unsave Bookmark.png";

  container.id = `recipe-${docId}`;
  container.innerHTML = `
        <img src="${image}" alt="${title}" class="recipe-image">
        <div class="recipe-content">
          <div class="recipe-header">
            <h3 class="recipe-title">${title}</h3>
            <img src="${bookmarkIconSrc}" class="bookmark-icon" id="bookmark-${docId}"
              onclick="toggleFavorite(this, '${docId}', '${title}', '${image}', '${item.statusIcon}', '${item.statusText}', '${item.statusClass}')" />
          </div>
          <div class="recipe-footer">
            <div class="recipe-status ${item.statusClass}">
              <img src="${item.statusIcon}" class="check-icon" /> ${item.statusText}
            </div>
            <img src="../Assets/Next Arrow.png" class="arrow-icon" onclick="window.location.href='recipe_screen.html?id=${docId}'" style="cursor: pointer;" />
          </div>
        </div>
    `;
}

function renderNoMatch(container) {
  container.innerHTML = `
        <div style="padding: 20px; text-align: center; background: white; border-radius: 8px;">
            <p style="color: #7f8c8d; font-size: 14px;">Tidak ada resep yang cocok dengan bahanmu saat ini.</p>
             <button onclick="window.location.href='../html/pantry.html'" 
                    style="margin-top:10px; padding:10px 20px; background:#b13324; color:white; border:none; border-radius:20px; cursor:pointer;">
                    Tambah Bahan
                </button>
        </div>
    `;
}

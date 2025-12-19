import {
  collection,
  getDocs,
  doc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase-init.js";

const CACHE_KEY = "recommendation_cache";

// Helper normalisasi
function normalize(str) {
  return str ? str.toLowerCase().trim() : "";
}

// ======================================================
// 1. CLEAR CACHE (Exported)
// Call this function whenever:
// - User adds/edits pantry items (add_pantry.js, pantry.js)
// - User updates allergies (nameAllergy.js)
// ======================================================
export function clearRecommendationCache() {
  try {
    sessionStorage.removeItem(CACHE_KEY);
    console.log("[Service] Recommendation cache cleared due to data update.");
  } catch (e) {
    console.warn("[Service] Error clearing cache:", e);
  }
}

// ======================================================
// 2. MAIN FUNCTION: GET RECOMMENDATIONS
// ======================================================
export async function getRecommendations(user) {
  if (!user || !user.uid) {
    console.warn("User ID tidak valid");
    return [];
  }

  // --- A. Event-Based Cache Check ---
  // We strictly check if data exists. We rely on other files
  // calling clearRecommendationCache() to invalidate this.
  try {
    const cachedData = sessionStorage.getItem(CACHE_KEY);

    if (cachedData) {
      console.log("[Service] Loading from Cache (Event-based)");
      return JSON.parse(cachedData);
    }
  } catch (e) {
    console.warn("[Service] Cache read error, fetching fresh:", e);
  }
  // ----------------------------------

  console.log("[Service] Cache empty or cleared. Fetching fresh data...");

  try {
    // --- B. Fetch Data in Parallel ---

    // 1. Fetch Pantry (Avail Ing)
    const pantryPromise = getDocs(
      collection(db, "users", user.uid, "avail_ing")
    );

    // 2. Fetch Favorites
    const favPromise = getDocs(collection(db, "users", user.uid, "favorit"));

    // 3. Fetch All Recipes
    const recipesPromise = getDocs(collection(db, "recipes"));

    // 4. Fetch User Profile (For Allergies/Avoid List)
    const userProfilePromise = getDoc(doc(db, "users", user.uid));

    // Wait for all requests to finish
    const [pantrySnap, favSnap, recipesSnap, userProfileSnap] =
      await Promise.all([
        pantryPromise,
        favPromise,
        recipesPromise,
        userProfilePromise,
      ]);

    // --- C. Process Data ---

    // 1. Process Pantry
    const userPantrySet = new Set();
    pantrySnap.forEach((doc) => {
      const data = doc.data();
      userPantrySet.add(normalize(data.name || data.nama_bahan || ""));
    });

    // 2. Process Favorites
    const favoritesSet = new Set();
    favSnap.forEach((doc) => favoritesSet.add(doc.id));

    // 3. Process Allergies (Field 'hindari')
    const avoidedIngredients = new Set();
    if (userProfileSnap.exists()) {
      const userData = userProfileSnap.data();
      if (userData.hindari && Array.isArray(userData.hindari)) {
        userData.hindari.forEach((ing) =>
          avoidedIngredients.add(normalize(ing))
        );
      }
    }

    // 4. Filter & Match Recipes
    let fullMatches = [];
    let partialMatches = [];

    recipesSnap.forEach((doc) => {
      const recipe = doc.data();
      const ingredientsNeeded = Array.isArray(recipe.nama_bahan)
        ? recipe.nama_bahan
        : [];

      // --- Allergy Filter ---
      // If recipe contains ANY ingredient in the avoided list, skip it completely.
      const hasAllergen = ingredientsNeeded.some((ing) =>
        avoidedIngredients.has(normalize(ing))
      );

      if (hasAllergen) {
        return;
      }

      // --- Ingredient Matching ---
      let matchCount = 0;
      ingredientsNeeded.forEach((ing) => {
        if (userPantrySet.has(normalize(ing))) matchCount++;
      });

      const totalNeeded = ingredientsNeeded.length;

      // Create lightweight object for cache
      const liteRecipeData = {
        nama_resep: recipe.nama_resep,
        url_gambar: recipe.url_gambar,
      };

      const item = {
        id: doc.id,
        data: liteRecipeData,
        matchCount: matchCount,
        totalNeeded: totalNeeded,
        isBookmarked: favoritesSet.has(doc.id),
        statusClass: "",
        statusIcon: "",
        statusText: "",
      };

      // Determine Status
      if (totalNeeded > 0 && matchCount === totalNeeded) {
        item.statusClass = "lengkap";
        item.statusIcon = "../Assets/Checkmark Ijo.png";
        item.statusText = "Bahan lengkap";
        fullMatches.push(item);
      } else if (matchCount > 0) {
        item.statusClass = "kurang";
        item.statusIcon = "../Assets/Checkmark Kuning.png";
        item.statusText = "Ada beberapa bahan";
        partialMatches.push(item);
      }
    });

    // Sort Partials by most matched ingredients
    partialMatches.sort((a, b) => b.matchCount - a.matchCount);

    // Combine: Full Matches first, then Partial Matches
    const finalResult = [...fullMatches, ...partialMatches];

    console.log(
      `[Service] Processed ${finalResult.length} safe recommendations.`
    );

    // --- D. Save to Cache ---
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(finalResult));
    } catch (quotaError) {
      console.warn("[Service] Cache quota exceeded.");
    }

    return finalResult;
  } catch (error) {
    console.error("[Service] Critical Error:", error);
    throw error;
  }
}

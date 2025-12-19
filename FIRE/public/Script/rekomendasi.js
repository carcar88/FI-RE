// Fungsi untuk memfilter resep
function filterRecipes(searchTerm) {
  const searchTermLower = searchTerm.toLowerCase().trim();
  // We select querySelectorAll INSIDE the function so it catches new elements
  const recipeItems = document.querySelectorAll(".recipe-item");

  recipeItems.forEach((item) => {
    const title =
      item.querySelector(".recipe-title")?.textContent.toLowerCase() || "";
    const isVisible = title.includes(searchTermLower);

    if (searchTermLower === "") {
      item.style.display = "flex";
    } else {
      item.style.display = isVisible ? "flex" : "none";
    }
  });
}

// Make this function global by attaching it to window
window.initSearch = function () {
  const searchInput = document.querySelector(".search-input");
  if (!searchInput) return;

  // Remove old listeners to prevent duplicates if called multiple times
  const newInput = searchInput.cloneNode(true);
  searchInput.parentNode.replaceChild(newInput, searchInput);

  newInput.addEventListener("input", function () {
    filterRecipes(this.value);
  });
};

// Keep the DOMContentLoaded listener just in case
document.addEventListener("DOMContentLoaded", window.initSearch);

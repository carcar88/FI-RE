// search.js

function debounce(func, wait) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

window.initSearch = function () {
  const searchInput = document.querySelector(".search-input");
  if (!searchInput) return;

  // Remove old listeners (cloneNode trick)
  const newInput = searchInput.cloneNode(true);
  searchInput.parentNode.replaceChild(newInput, searchInput);

  // Attach new listener
  newInput.addEventListener(
    "input",
    debounce(function (e) {
      const term = e.target.value;

      // This function exists in recipe_loader.js
      if (window.performRecipeSearch) {
        window.performRecipeSearch(term);
      } else {
        console.error("performRecipeSearch function is missing!");
      }
    }, 500)
  ); // Waits 500ms after typing stops
};

document.addEventListener("DOMContentLoaded", window.initSearch);

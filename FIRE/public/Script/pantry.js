import {
  signInAnonymously,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDocs,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  collection,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Import initialized auth/db
import { app, auth, db } from "./firebase-init.js";
// IMPORT THE CACHE CLEARING FUNCTION
import { clearRecommendationCache } from "./main_service.js";

document.addEventListener("DOMContentLoaded", function () {
  const pantryContent = document.querySelector(".pantry-content");
  const DELETED_ITEMS_KEY = "deleted_items_v1";
  const EDIT_KEY = "edited_quantities_v1";
  const EDIT_UNITS_KEY = "edited_units_v1";

  function titleCase(str) {
    if (!str) return "";
    str = str.toLowerCase().split(" ");
    for (var i = 0; i < str.length; i++) {
      str[i] = str[i].charAt(0).toUpperCase() + str[i].slice(1);
    }
    return str.join(" ");
  }

  // 1. Setup State Variables
  const editedQuantities = {};
  const editedUnits = {};

  // Load any local edits (pending saves)
  const editedQtyRaw = localStorage.getItem(EDIT_KEY);
  if (editedQtyRaw) Object.assign(editedQuantities, JSON.parse(editedQtyRaw));

  const editedUnitsRaw = localStorage.getItem(EDIT_UNITS_KEY);
  if (editedUnitsRaw) Object.assign(editedUnits, JSON.parse(editedUnitsRaw));

  // 2. Define Maps and Orders
  const categoryMap = {
    meat: "Daging",
    daging: "Daging",
    seafood: "Seafood",
    vegetable: "Sayuran",
    sayuran: "Sayuran",
    sayur: "Sayuran",
    fruit: "Buah",
    buah: "Buah",
    dairy: "Produk Susu",
    "produk susu": "Produk Susu",
    carb: "Karbohidrat",
    karbohidrat: "Karbohidrat",
    drink: "Minuman",
    minuman: "Minuman",
    spices: "Bumbu & Pelengkap",
    bumbu: "Bumbu & Pelengkap",
    others: "Lainnya",
    lainnya: "Lainnya",
  };

  const desiredCategoryOrder = [
    "Sayuran",
    "Buah",
    "Daging",
    "Seafood",
    "Karbohidrat",
    "Produk Susu",
    "Bumbu & Pelengkap",
    "Minuman",
    "Lainnya",
  ];

  // --- MAIN EXECUTION FLOW ---

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      console.log("[v2] User detected:", user.uid);

      // 1. Fetch Data from Firestore
      const groupedData = await fetchPantryData(user);

      // 2. Render the UI
      renderPantryUI(groupedData);
    } else {
      console.log("[v2] No user signed in.");
    }
  });

  // --- FUNCTIONS ---

  async function fetchPantryData(user) {
    try {
      const pantryRef = collection(db, "users", user.uid, "avail_ing");
      const querySnapshot = await getDocs(pantryRef);

      const structuredData = {};
      // Initialize arrays
      desiredCategoryOrder.forEach((cat) => (structuredData[cat] = []));

      querySnapshot.forEach((doc) => {
        const data = doc.data();

        // A. Map Category
        const rawCat = (
          data.category ||
          data.kategori ||
          "others"
        ).toLowerCase();
        const displayCat = categoryMap[rawCat] || "Lainnya";

        if (!structuredData[displayCat]) {
          structuredData[displayCat] = [];
        }

        // B. Format Item
        structuredData[displayCat].push({
          id: doc.id,
          name: titleCase(data.nama_bahan || data.name),
          // Use edited quantity if exists locally, otherwise use DB value
          quantity: Number(data.jumlah || 0),
          unit: data.satuan || "Pcs",
          image: data.url_gambar || "../Assets/placeholder.svg",
          bought: data.tanggal_beli || "",
        });
      });

      console.log("Firestore Data Loaded:", structuredData);
      return structuredData;
    } catch (error) {
      console.error("Error fetching data:", error);
      return {};
    }
  }

  function renderPantryUI(groupedData) {
    if (!pantryContent) return;
    pantryContent.innerHTML = ""; // Clear loading state

    const isEditMode = document.body.classList.contains("edit-mode");
    const deletedItems = getDeletedItems();

    // Loop through categories in the desired order
    desiredCategoryOrder.forEach((categoryName) => {
      let items = groupedData[categoryName] || [];

      // Filter out deleted items
      items = items.filter((item) => !deletedItems.includes(item.id));

      if (items.length === 0) return; // Skip empty categories

      // Create Section
      const categorySection = document.createElement("section");
      categorySection.className = "category";

      const categoryHeader = document.createElement("div");
      categoryHeader.className = "category-header";
      categoryHeader.innerHTML = `
        <h2 class="category-title">${categoryName}</h2>
        <img src="../Assets/up.png" alt="" class="arrow ${
          isEditMode ? "rotated" : ""
        }" />
      `;

      const itemList = document.createElement("div");
      itemList.className = "item-list";

      // Logic: In edit mode, show items expanded. In normal mode, default to open.
      if (!isEditMode) {
        itemList.classList.remove("collapsed-list");
      }

      items.forEach((item) => {
        const card = document.createElement("div");
        card.className = "item-card";
        card.dataset.itemId = item.id;
        card.dataset.category = categoryName;

        // Check if there is a local unsaved edit for this item
        const displayQty =
          editedQuantities[item.id] !== undefined
            ? editedQuantities[item.id]
            : item.quantity;
        const displayUnit =
          editedUnits[item.id] !== undefined ? editedUnits[item.id] : item.unit;

        if (isEditMode) {
          card.classList.add("edit-card");
          card.innerHTML = `
            <button class="remove-btn">×</button>
            <img src="${item.image}" alt="${item.name}" />
            <h3>${item.name}</h3>
            <div class="quantity-control">
              <button class="decrease" type="button">−</button>
              <span class="quantity">${displayQty}</span>
              <button class="increase" type="button">+</button>
            </div>
            <span>Bought: ${item.bought}</span>
          `;
        } else {
          card.innerHTML = `
            <img src="${item.image}" alt="${item.name}" />
            <h3>${item.name}</h3>
            <p>${displayQty} ${displayUnit}</p>
            <span>Bought: ${item.bought}</span>
          `;
        }
        itemList.appendChild(card);
      });

      categorySection.appendChild(categoryHeader);
      categorySection.appendChild(itemList);
      pantryContent.appendChild(categorySection);
    });

    // Re-attach all event listeners now that elements exist
    attachEventListeners();
  }

  function attachEventListeners() {
    // 1. Collapse Headers
    document.querySelectorAll(".category-header").forEach((header) => {
      header.addEventListener("click", function () {
        const category = this.closest(".category");
        const itemList = category.querySelector(".item-list");
        const arrow = this.querySelector(".arrow");

        itemList.classList.toggle("collapsed-list");
        arrow.classList.toggle("rotated");
      });
    });

    // 2. Quantity Controls (Increase)
    document.querySelectorAll(".increase").forEach((btn) => {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        const quantitySpan = this.parentElement.querySelector(".quantity");
        const itemCard = this.closest(".item-card");
        const itemId = itemCard.dataset.itemId;

        let value = Number(quantitySpan.textContent) || 0;
        value++;
        quantitySpan.textContent = value;
        editedQuantities[itemId] = value;
        // Save to local storage in case of refresh
        localStorage.setItem(EDIT_KEY, JSON.stringify(editedQuantities));
      });
    });

    // 3. Quantity Controls (Decrease)
    document.querySelectorAll(".decrease").forEach((btn) => {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        const quantitySpan = this.parentElement.querySelector(".quantity");
        const itemCard = this.closest(".item-card");
        const itemId = itemCard.dataset.itemId;

        let value = Number(quantitySpan.textContent) || 0;
        if (value > 0) {
          value--;
          quantitySpan.textContent = value;
          editedQuantities[itemId] = value;
          localStorage.setItem(EDIT_KEY, JSON.stringify(editedQuantities));
        }
      });
    });

    // 4. Remove Button
    document.querySelectorAll(".remove-btn").forEach((btn) => {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        const itemCard = this.closest(".item-card");
        const itemId = itemCard.dataset.itemId;

        // Add to deleted list (Local Storage for now)
        const deletedItems = getDeletedItems();
        if (!deletedItems.includes(itemId)) {
          deletedItems.push(itemId);
        }
        localStorage.setItem(DELETED_ITEMS_KEY, JSON.stringify(deletedItems));

        itemCard.remove();
      });
    });
  }

  // --- HELPERS ---

  function getDeletedItems() {
    const raw = localStorage.getItem(DELETED_ITEMS_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  // Back Button
  const backBtn = document.querySelector(".back-btn");
  if (backBtn) {
    backBtn.addEventListener("click", () => {
      window.location.href = "../html/dashboard.html";
    });
  }

  const backBtnEdit = document.querySelector("#back-btn-edit");
  if (backBtnEdit) {
    backBtnEdit.addEventListener("click", () => {
      // Fixed variable name here
      window.location.href = "../html/pantry.html";
    });
  }

  // Save Button
  const saveBtn = document.querySelector(".save-btn");
  if (saveBtn) {
    saveBtn.addEventListener("click", async function () {
      const user = auth.currentUser;

      if (!user) {
        alert("User not logged in. Cannot save changes.");
        return;
      }

      // Visual Feedback
      const originalText = saveBtn.textContent;
      saveBtn.textContent = "Menyimpan...";
      saveBtn.disabled = true;

      try {
        const updatePromises = [];
        const deletePromises = [];

        // 1. PROCESS EDITS
        for (const [docId, newQty] of Object.entries(editedQuantities)) {
          const itemRef = doc(db, "users", user.uid, "avail_ing", docId);
          updatePromises.push(
            updateDoc(itemRef, {
              jumlah: Number(newQty),
              tanggal_update: new Date().toISOString().split("T")[0],
            })
          );
        }

        // 2. PROCESS DELETES
        const deletedItems = getDeletedItems();
        for (const docId of deletedItems) {
          const itemRef = doc(db, "users", user.uid, "avail_ing", docId);
          deletePromises.push(deleteDoc(itemRef));
        }

        // 3. EXECUTE ALL FIRESTORE OPERATIONS
        await Promise.all([...updatePromises, ...deletePromises]);

        console.log("Firestore updated successfully.");

        // --- CRITICAL STEP: CLEAR RECOMMENDATION CACHE ---
        // This ensures Dashboard recalculates recipes based on new stock
        clearRecommendationCache();
        // -------------------------------------------------

        // 4. CLEANUP LOCAL STORAGE
        localStorage.removeItem(EDIT_KEY);
        localStorage.removeItem(EDIT_UNITS_KEY);
        localStorage.removeItem(DELETED_ITEMS_KEY);

        // 5. REDIRECT
        window.location.href = "pantry.html";
      } catch (error) {
        console.error("Error updating Firestore:", error);
        alert("Gagal menyimpan perubahan. Silakan coba lagi.");

        // Reset button if failed
        saveBtn.textContent = originalText;
        saveBtn.disabled = false;
      }
    });
  }
});

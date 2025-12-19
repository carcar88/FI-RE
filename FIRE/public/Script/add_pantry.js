import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDocs,
  setDoc,
  getDoc,
  collection,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { app, auth, db } from "./firebase-init.js";
// IMPORT THE CACHE CLEARING FUNCTION
import { clearRecommendationCache } from "./main_service.js";

document.addEventListener("DOMContentLoaded", () => {
  const backBtn = document.querySelector(".back-btn");
  const tabsContainer = document.querySelector(".category-tabs");
  const itemGrid = document.getElementById("itemGrid");
  const searchInput = document.getElementById("searchInput");
  const modal = document.getElementById("modal");
  const modalName = document.getElementById("modal-name");
  const modalImg = document.getElementById("modal-img");
  const modalClose = document.getElementById("modalClose");
  const modalSave = document.getElementById("modalSave");
  const qtyInput = document.getElementById("qty");
  const unitSelect = document.getElementById("unit");
  const purchaseDate = document.getElementById("purchase-date");
  const selectedUnitDisplay = document.getElementById("selectedUnitDisplay");

  let data = {};
  let activeCategory = "";

  const desiredCategoryOrder = [
    "sayur",
    "buah",
    "daging",
    "seafood",
    "karbohidrat",
    "produk susu",
    "bumbu",
    "lainnya",
  ];

  if (unitSelect && selectedUnitDisplay) {
    unitSelect.addEventListener("change", function () {
      selectedUnitDisplay.textContent = this.value;
    });
  }

  // --- 1. FETCH DATA ---
  async function populateDataFromFirebase() {
    try {
      const querySnapshot = await getDocs(collection(db, "ingredients"));
      data = {};

      querySnapshot.forEach((doc) => {
        const item = doc.data();
        const category = item.kategori || "Lainnya";

        if (!data[category]) {
          data[category] = [];
        }

        data[category].push({
          name: titleCase(item.nama_bahan),
          img: item.url_gambar,
          id: doc.id,
          realCategory: category,
        });
      });

      console.log("Data loaded:", data);

      const availableCategories = desiredCategoryOrder.filter(
        (cat) => data[cat]
      );
      if (availableCategories.length > 0) {
        activeCategory = availableCategories[0];
      } else if (Object.keys(data).length > 0) {
        activeCategory = Object.keys(data)[0];
      }

      buildTabs();
      renderGrid();
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  }

  // --- 2. RENDER TABS ---
  function buildTabs() {
    tabsContainer.innerHTML = "";

    desiredCategoryOrder.forEach((cat) => {
      if (data[cat] && data[cat].length > 0) {
        const btn = document.createElement("button");
        btn.className = "tab" + (cat === activeCategory ? " active" : "");
        btn.textContent = titleCase(cat);
        btn.dataset.category = cat;

        btn.addEventListener("click", () => {
          activeCategory = cat;
          searchInput.value = ""; // Clear search

          document
            .querySelectorAll(".tab")
            .forEach((t) => t.classList.remove("active"));
          btn.classList.add("active");

          renderGrid();
        });

        tabsContainer.appendChild(btn);
      }
    });
  }

  // --- 3. RENDER GRID ---
  function renderGrid(filter = "") {
    itemGrid.innerHTML = "";
    let list = [];

    const searchTerm = filter.toLowerCase().trim();
    const allTabs = document.querySelectorAll(".tab");

    if (searchTerm === "") {
      // Restore Tabs
      allTabs.forEach((tab) => {
        if (tab.dataset.category === activeCategory) {
          tab.classList.add("active");
        } else {
          tab.classList.remove("active");
        }
      });
      list = data[activeCategory] ? data[activeCategory] : [];
    } else {
      // Search Mode: Deactivate tabs
      allTabs.forEach((tab) => tab.classList.remove("active"));
      Object.values(data).forEach((categoryItems) => {
        list = list.concat(categoryItems);
      });
      list = list.filter((it) => it.name.toLowerCase().includes(searchTerm));
    }

    if (list.length === 0) {
      itemGrid.innerHTML = `<p style="text-align:center; width:100%; color:gray; margin-top:20px;">Tidak ada bahan ditemukan.</p>`;
      return;
    }

    list.forEach((it) => {
      const card = document.createElement("div");
      card.className = "item-card";

      card.innerHTML = `
        <img src="${it.img}" alt="${it.name}">
        <h3>${it.name}</h3>
      `;

      card.addEventListener("click", () => openModal(it));
      itemGrid.appendChild(card);
    });
  }

  // --- 4. MODAL LOGIC ---
  function openModal(item) {
    modalName.textContent = item.name;
    modalImg.src = item.img;
    qtyInput.value = 1;
    unitSelect.value = "Pcs";
    purchaseDate.value = "";

    if (selectedUnitDisplay) {
      selectedUnitDisplay.textContent = unitSelect.value;
    }

    modal.dataset.name = item.name;
    modal.dataset.img = item.img;
    modal.dataset.category = item.realCategory || activeCategory;

    modal.classList.remove("hidden");
  }

  function closeModal() {
    modal.classList.add("hidden");
  }

  modalClose.addEventListener("click", closeModal);

  // --- 5. SAVE LOGIC (UPDATED) ---
  modalSave.addEventListener("click", async () => {
    modalSave.disabled = true;
    modalSave.textContent = "Menyimpan...";

    const item = {
      name: modal.dataset.name,
      img: modal.dataset.img,
      qty: Number.parseFloat(qtyInput.value),
      unit: unitSelect.value,
      bought: purchaseDate.value,
      category: modal.dataset.category,
    };

    const success = await addToPantry(item);

    if (success) {
      closeModal();
      window.location.href = "../html/pantry.html";
    } else {
      modalSave.disabled = false;
      modalSave.textContent = "Simpan";
    }
  });

  async function addToPantry(item) {
    if (!item.bought || item.bought.trim() === "") {
      alert("Tanggal pembelian harus diisi!");
      modalSave.disabled = false;
      modalSave.textContent = "Simpan";
      purchaseDate.focus();
      return false;
    }

    const user = auth.currentUser;
    if (!user) {
      alert("You must be logged in to save items.");
      return false;
    }

    try {
      const docId = item.name.toLowerCase().trim().replace(/\s+/g, "_");
      const docRef = doc(db, "users", user.uid, "avail_ing", docId);
      const docSnap = await getDoc(docRef);

      let finalQty = item.qty;
      let finalDate = item.bought;

      if (docSnap.exists()) {
        const existingData = docSnap.data();

        // FIX 1: Use 'jumlah' to prevent NaN error
        const oldQty = Number(existingData.jumlah) || 0;
        finalQty = oldQty + Number(item.qty);

        // FIX 2: Keep oldest date
        if (
          existingData.tanggal_beli &&
          existingData.tanggal_beli < finalDate
        ) {
          finalDate = existingData.tanggal_beli;
          console.log("Keeping older existing date:", finalDate);
        }
      }

      await setDoc(docRef, {
        nama_bahan: item.name,
        url_gambar: item.img,
        jumlah: finalQty,
        satuan: item.unit,
        tanggal_beli: finalDate,
        kategori: item.category,
        tanggal_update: new Date(),
        name: item.name,
      });

      console.log("Item saved successfully. Qty:", finalQty);

      // CRITICAL: Clear cache so dashboard updates!
      clearRecommendationCache();

      return true;
    } catch (error) {
      console.error("Error saving to Firestore:", error);
      alert("Gagal menyimpan data.");
      return false;
    }
  }

  // --- UTILS ---
  function titleCase(str) {
    if (!str) return "";
    str = str.toLowerCase().split(" ");
    for (var i = 0; i < str.length; i++) {
      str[i] = str[i].charAt(0).toUpperCase() + str[i].slice(1);
    }
    return str.join(" ");
  }

  backBtn.addEventListener("click", () => {
    window.location.href = "../html/pantry.html";
  });

  searchInput.addEventListener("input", (e) => {
    renderGrid(e.target.value);
  });

  populateDataFromFirebase();
});

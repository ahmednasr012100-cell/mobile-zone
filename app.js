// ==========================================
// MOBILE ZONE - SUPABASE CONFIGURATION
// ==========================================

const SUPABASE_URL = "https://pssrzxzbirolbprhhglk.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_MfMu94r68QDANMAqnH4_xg_z3VbJ1cx";

// ==========================================
// GLOBAL VARIABLES
// ==========================================

let products = [];
let cart = [];
let activeBrand = "all";
let activeCategory = "all";
let isLoadingProducts = true;
let loadErrorMessage = "";

const grid = document.getElementById("productGrid");

const money = n =>
  new Intl.NumberFormat("ar-EG").format(Number(n) || 0) + " ج.م";

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================

function showToast(message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;

  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add("show"));

  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 260);
  }, 2400);
}

// ==========================================
// LOADING SKELETONS
// ==========================================

function renderSkeletons(count = 4) {
  document.getElementById("resultCount").textContent = "جاري التحميل...";

  grid.innerHTML = Array.from({ length: count }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-box skeleton-img"></div>
      <div class="skeleton-box skeleton-line short"></div>
      <div class="skeleton-box skeleton-line"></div>
      <div class="skeleton-box skeleton-btn"></div>
    </div>
  `).join("");
}

// ==========================================
// NORMALIZE PRODUCTS
// ==========================================

function normalizeProduct(row, index) {
  return {
    id: row.id ?? index + 1,
    brand: String(row.brand || row.company || "MOBILE ZONE"),
    category: String(row.category || row.type || "").toLowerCase(),
    name: String(row.name || row.title || "منتج بدون اسم"),
    specs: String(row.specs || row.description || "مواصفات متوفرة بالمتجر"),
    price: Number(row.price ?? 0),
    tag: String(row.tag || row.badge || "متوفر"),
    imageUrl: row.image_url || row.image || ""
  };
}

// ==========================================
// FETCH PRODUCTS FROM SUPABASE
// ==========================================

async function fetchProductsFromSupabase() {

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("يرجى ضبط إعدادات Supabase أولًا.");
  }

  const cleanUrl = SUPABASE_URL
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/+$/, "");

  const endpoint =
    `${cleanUrl}/rest/v1/products?select=*&order=id.asc`;

  const response = await fetch(endpoint, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Accept: "application/json"
    }
  });

  if (!response.ok) {

    const errText = await response.text().catch(() => "");

    if (response.status === 401) {
      throw new Error(
        "مفتاح Supabase غير مقبول (401). تأكد من صحة المفتاح العام وأنه تابع لنفس المشروع."
      );
    }

    if (response.status === 403) {
      throw new Error(
        "تم رفض الوصول إلى المنتجات (403). راجع صلاحيات RLS وسياسات القراءة في Supabase."
      );
    }

    throw new Error(
      `تعذر جلب المنتجات من قاعدة البيانات (${response.status})`
      + (errText ? `: ${errText}` : "")
    );
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("البيانات المستلمة من قاعدة البيانات غير متوقعة.");
  }

  return data
    .filter(item =>
      item.is_active === undefined ||
      item.is_active === null ||
      Boolean(item.is_active)
    )
    .map(normalizeProduct);
}

// ==========================================
// RENDER PRODUCTS
// ==========================================

function renderProducts() {

  if (isLoadingProducts) {
    renderSkeletons(4);
    return;
  }

  if (loadErrorMessage) {

    document.getElementById("resultCount").textContent = "0 منتجات";

    grid.innerHTML = `
      <div class="state-box error">
        <p>${loadErrorMessage}</p>
        <button class="retry-btn" id="retryProductsBtn" type="button">
          إعادة المحاولة
        </button>
      </div>
    `;

    const retryBtn = document.getElementById("retryProductsBtn");

    if (retryBtn) {
      retryBtn.addEventListener("click", () => initProducts());
    }

    return;
  }

  const query = document
    .getElementById("searchInput")
    .value.trim()
    .toLowerCase();

  let list = products.filter(p => {

    const matchesBrand =
      activeBrand === "all" ||
      p.brand.toLowerCase() === activeBrand.toLowerCase();

    const matchesCategory =
      activeCategory === "all" ||
      (
        activeCategory === "accessories" &&
        (
          p.category.includes("access") ||
          p.category.includes("إكسسوار") ||
          p.brand.toLowerCase() === "accessories"
        )
      );

    const matchesSearch =
      !query ||
      p.name.toLowerCase().includes(query) ||
      p.brand.toLowerCase().includes(query) ||
      p.specs.toLowerCase().includes(query);

    return matchesBrand && matchesCategory && matchesSearch;
  });

  const sort = document.getElementById("sortFilter").value;

  if (sort === "low") {
    list.sort((a, b) => a.price - b.price);
  }

  if (sort === "high") {
    list.sort((a, b) => b.price - a.price);
  }

  document.getElementById("resultCount").textContent =
    `${list.length} منتجات`;

  if (!list.length) {

    grid.innerHTML = `
      <div class="state-box">
        <p>
          ${products.length
            ? "لا توجد منتجات مطابقة للبحث أو الفلتر الحالي."
            : "لا توجد منتجات مضافة في المتجر حاليًا."
          }
        </p>

        ${products.length
          ? `<button class="retry-btn" id="resetFiltersBtn" type="button">
               عرض كل المنتجات
             </button>`
          : ""
        }
      </div>
    `;

    const resetBtn = document.getElementById("resetFiltersBtn");

    if (resetBtn) {

      resetBtn.addEventListener("click", () => {

        document.getElementById("searchInput").value = "";
        document.getElementById("brandFilter").value = "all";
        document.getElementById("sortFilter").value = "featured";

        activeBrand = "all";
        activeCategory = "all";

        document.querySelectorAll(".category-card").forEach((btn, idx) => {
          btn.classList.toggle("active", idx === 0);
        });

        renderProducts();
      });
    }

    return;
  }

  grid.innerHTML = list.map(p => {

    const safeName = p.name.replace(/"/g, "&quot;");

    const visualContent = p.imageUrl
      ? `<img src="${p.imageUrl}" alt="${safeName}" loading="lazy">`
      : `<div class="phone-art"></div>`;

    return `
      <article class="product-card">

        <div class="product-image">
          <span class="badge">${p.tag}</span>
          ${visualContent}
        </div>

        <div class="product-info">

          <span class="product-brand">${p.brand}</span>

          <h3>${p.name}</h3>

          <p class="specs">${p.specs}</p>

          <div class="price">${money(p.price)}</div>

          <button
            class="add-btn"
            type="button"
            data-add-id="${p.id}">
            ＋ أضف إلى السلة
          </button>

        </div>

      </article>
    `;

  }).join("");
}

// ==========================================
// ADD TO CART
// ==========================================

function addToCart(id, btnEl) {

  const p = products.find(x => String(x.id) === String(id));

  if (!p) return;

  const found = cart.find(x => String(x.id) === String(id));

  if (found) {
    found.qty++;
  } else {
    cart.push({ ...p, qty: 1 });
  }

  if (btnEl) {

    const originalText = btnEl.textContent;

    btnEl.classList.add("added");
    btnEl.textContent = "✓ تمت الإضافة";

    setTimeout(() => {
      btnEl.classList.remove("added");
      btnEl.textContent = originalText;
    }, 850);
  }

  renderCart({
    animateTotal: true,
    bumpCount: true
  });

  showToast(`تمت إضافة "${p.name}" إلى السلة`);

  openCart();
}

// ==========================================
// RENDER CART
// ==========================================

function renderCart({
  animateTotal = false,
  bumpCount = false
} = {}) {

  const countEl = document.getElementById("cartCount");
  const totalEl = document.getElementById("cartTotal");
  const itemsEl = document.getElementById("cartItems");

  const totalCount = cart.reduce((s, p) => s + p.qty, 0);

  const totalPrice = cart.reduce(
    (s, p) => s + p.price * p.qty,
    0
  );

  countEl.textContent = totalCount;
  totalEl.textContent = money(totalPrice);

  if (bumpCount) {

    countEl.classList.remove("bump");

    void countEl.offsetWidth;

    countEl.classList.add("bump");

    setTimeout(() => countEl.classList.remove("bump"), 280);
  }

  if (animateTotal) {

    totalEl.classList.remove("updated");

    void totalEl.offsetWidth;

    totalEl.classList.add("updated");

    setTimeout(() => totalEl.classList.remove("updated"), 260);
  }

  itemsEl.innerHTML = cart.length

    ? cart.map(p => `

        <div class="cart-line" data-cart-row="${p.id}">

          <div>
            <b>${p.name}</b>
            <br>
            <span>${p.qty} × ${money(p.price)}</span>
          </div>

          <button type="button" data-remove-id="${p.id}">
            حذف
          </button>

        </div>

      `).join("")

    : `<p class="empty-cart">السلة فارغة حاليًا.</p>`;
}

// ==========================================
// REMOVE FROM CART
// ==========================================

function removeFromCart(id) {

  const row = document.querySelector(`[data-cart-row="${id}"]`);

  if (row) {

    row.classList.add("removing");

    setTimeout(() => {

      cart = cart.filter(p => String(p.id) !== String(id));

      renderCart({
        animateTotal: true,
        bumpCount: true
      });

      showToast("تم حذف المنتج من السلة");

    }, 240);

  } else {

    cart = cart.filter(p => String(p.id) !== String(id));

    renderCart({
      animateTotal: true,
      bumpCount: true
    });
  }
}

// ==========================================
// CART DRAWER
// ==========================================

function openCart() {

  document.getElementById("cartDrawer").classList.add("open");

  document.getElementById("overlay").classList.add("show");
}

function closeCart() {

  document.getElementById("cartDrawer").classList.remove("open");

  document.getElementById("overlay").classList.remove("show");
}

// ==========================================
// EVENT LISTENERS
// ==========================================

grid.addEventListener("click", e => {

  const addBtn = e.target.closest("[data-add-id]");

  if (!addBtn) return;

  addToCart(addBtn.dataset.addId, addBtn);
});

document.getElementById("cartItems").addEventListener("click", e => {

  const rmBtn = e.target.closest("[data-remove-id]");

  if (!rmBtn) return;

  removeFromCart(rmBtn.dataset.removeId);
});

document.getElementById("openCart").addEventListener("click", openCart);

document.getElementById("closeCart").addEventListener("click", closeCart);

document.getElementById("overlay").addEventListener("click", closeCart);

// ==========================================
// SEARCH AND FILTERS
// ==========================================

document.getElementById("searchInput").addEventListener(
  "input",
  renderProducts
);

document.getElementById("brandFilter").addEventListener("change", e => {

  activeBrand = e.target.value;

  renderProducts();
});

document.getElementById("sortFilter").addEventListener("change", renderProducts);

// ==========================================
// CATEGORY FILTER
// ==========================================

document.querySelectorAll(".category-card").forEach(btn => {

  btn.addEventListener("click", () => {

    document.querySelectorAll(".category-card").forEach(x => {
      x.classList.remove("active");
    });

    btn.classList.add("active");

    activeBrand = btn.dataset.brand || "all";

    activeCategory = btn.dataset.category || "all";

    document.getElementById("brandFilter").value = activeBrand;

    renderProducts();

    document.getElementById("products").scrollIntoView({
      behavior: "smooth"
    });
  });
});

// ==========================================
// MOBILE MENU
// ==========================================

const menuBtn = document.getElementById("menuBtn");

const mainNav = document.getElementById("mainNav");

menuBtn.addEventListener("click", () => {

  const isOpen = mainNav.classList.toggle("show");

  menuBtn.setAttribute("aria-expanded", String(isOpen));

  menuBtn.textContent = isOpen ? "✕" : "☰";
});

mainNav.querySelectorAll("a").forEach(link => {

  link.addEventListener("click", () => {

    mainNav.classList.remove("show");

    menuBtn.setAttribute("aria-expanded", "false");

    menuBtn.textContent = "☰";
  });
});

// ==========================================
// HEADER SCROLL EFFECT
// ==========================================

window.addEventListener("scroll", () => {

  const header = document.getElementById("mainHeader");

  if (header) {

    header.classList.toggle(
      "scrolled",
      window.scrollY > 24
    );
  }

}, { passive: true });

// ==========================================
// SCROLL REVEAL
// ==========================================

function initScrollReveal() {

  const items = document.querySelectorAll(".reveal-item");

  if (!("IntersectionObserver" in window)) {

    items.forEach(el => el.classList.add("is-visible"));

    return;
  }

  const observer = new IntersectionObserver(entries => {

    entries.forEach(entry => {

      if (entry.isIntersecting) {

        entry.target.classList.add("is-visible");

        observer.unobserve(entry.target);
      }
    });

  }, {
    threshold: 0.12,
    rootMargin: "0px 0px -30px 0px"
  });

  items.forEach(el => observer.observe(el));
}

// ==========================================
// CHECKOUT
// ==========================================

document.getElementById("checkoutBtn").addEventListener("click", () => {

  const btn = document.getElementById("checkoutBtn");

  if (!cart.length) {

    showToast("السلة فارغة. أضف منتجًا أولًا.");

    return;
  }

  btn.classList.add("is-loading");

  btn.disabled = true;

  const lines = cart.map(p =>
    `${p.name} × ${p.qty} - ${money(p.price * p.qty)}`
  ).join("%0A");

  const total = money(
    cart.reduce((s, p) => s + p.price * p.qty, 0)
  );

  const phone = "";

  setTimeout(() => {

    btn.classList.remove("is-loading");

    btn.disabled = false;

    if (!phone) {

      showToast(
        "السلة جاهزة. سيتم ربط الطلب برقم واتساب المحل ونظام الطلبات."
      );

      return;
    }

    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(
        "طلب جديد من MOBILE ZONE\n" +
        decodeURIComponent(lines) +
        "\nالإجمالي: " +
        total
      )}`,
      "_blank"
    );

  }, 450);
});

// ==========================================
// INITIALIZE PRODUCTS
// ==========================================

async function initProducts() {

  isLoadingProducts = true;

  loadErrorMessage = "";

  renderProducts();

  try {

    products = await fetchProductsFromSupabase();

    loadErrorMessage = "";

  } catch (err) {

    products = [];

    loadErrorMessage = err && err.message
      ? err.message
      : "تعذر تحميل المنتجات من قاعدة البيانات.";

    console.error("MOBILE ZONE Supabase Error:", err);

  } finally {

    isLoadingProducts = false;

    renderProducts();
  }
}

// ==========================================
// START APPLICATION
// ==========================================

initScrollReveal();

initProducts();

renderCart();

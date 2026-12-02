const SUPABASE_URL = "https://pssrzxzbirolbprhhglk.supabase.co";
const SUPABASE_KEY = "sb_publishable_MfMu94r68QDANMAqnH4_xg_z3VbJ1cx";
const WHATSAPP_PHONE = ""; // اكتب رقم المحل الدولي بدون +، مثال: 2010xxxxxxx

let products = [];
let cart = loadCart();
let activeBrand = "all";
let activeCategory = "all";
let isLoadingProducts = true;
let loadErrorMessage = "";

const $ = id => document.getElementById(id);
const grid = $("productGrid");
const money = n => new Intl.NumberFormat("ar-EG").format(Number(n) || 0) + " ج.م";
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("mobileZoneCart") || "[]");
    return Array.isArray(saved) ? saved.filter(p => p && p.id != null && Number(p.qty) > 0) : [];
  } catch { return []; }
}

function saveCart() {
  try { localStorage.setItem("mobileZoneCart", JSON.stringify(cart)); } catch {}
}

function showToast(message) {
  const container = $("toastContainer");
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

function renderSkeletons(count = 4) {
  $("resultCount").textContent = "جاري التحميل...";
  grid.innerHTML = Array.from({length:count}, () =>
    `<div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-box skeleton-img"></div>
      <div class="skeleton-box skeleton-line short"></div>
      <div class="skeleton-box skeleton-line"></div>
      <div class="skeleton-box skeleton-btn"></div>
    </div>`
  ).join("");
}

function normalizeProduct(row, index) {
  const categoryName = row.categories?.name || row.category?.name || "";
  const brand = row.brand || row.company ||
    (["Samsung","Apple","Xiaomi","OPPO","Infinix","Realme"].includes(categoryName) ? categoryName : "");

  const categoryText = `${categoryName} ${row.category || ""}`.toLowerCase();
  const isAccessory = /access|إكسسوار|اكسسوار/.test(categoryText) || categoryName === "إكسسوارات";

  return {
    id: row.id ?? index + 1,
    brand: brand || (isAccessory ? "إكسسوارات" : "MOBILE ZONE"),
    category: isAccessory ? "accessories" : categoryText,
    name: String(row.name || row.title || "منتج بدون اسم"),
    specs: String(row.specs || row.description || "مواصفات متوفرة بالمتجر"),
    price: Number(row.price ?? 0),
    tag: String(row.tag || row.badge || (Number(row.stock) === 0 ? "غير متوفر" : "متوفر")),
    imageUrl: row.image_url || row.image || "",
    stock: Number(row.stock ?? 0)
  };
}

async function fetchProductsFromSupabase() {
  const endpoint = `${SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/products?select=*,categories(name)&order=id.asc`;

  const response = await fetch(endpoint, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");

    if (response.status === 401 || response.status === 403) {
      throw new Error("تعذر الوصول إلى المنتجات. راجع مفتاح Supabase وسياسات القراءة (RLS).");
    }

    throw new Error(`تعذر تحميل المنتجات (${response.status}). ${details.slice(0,180)}`);
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("صيغة بيانات المنتجات غير متوقعة.");
  }

  return data.filter(p => p.is_active !== false).map(normalizeProduct);
}

function renderProducts() {
  if (isLoadingProducts) return renderSkeletons();

  if (loadErrorMessage) {
    $("resultCount").textContent = "";

    grid.innerHTML = `
      <div class="state-box error">
        <p>${escapeHTML(loadErrorMessage)}</p>
        <button class="retry-btn" id="retryProductsBtn" type="button">
          إعادة المحاولة
        </button>
      </div>`;

    $("retryProductsBtn")?.addEventListener("click", initProducts);
    return;
  }

  const query = $("searchInput").value.trim().toLocaleLowerCase("ar");

  let list = products.filter(p => {
    const brandMatch =
      activeBrand === "all" ||
      p.brand.toLowerCase() === active

// ===== إعدادات Supabase =====
// الـ URL والـ publishable key آمنين في المتصفح لأن الحماية بتتم عن طريق RLS.
// لا تحط هنا أبدًا مفتاح service_role أو secret.
const SUPABASE_URL = "https://pssrzxzbirolbprhhglk.supabase.co";
const SUPABASE_KEY = "sb_publishable_MfMu94r68QDANMAqnH4_xg_z3VbJ1cx";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== الحالة =====
let products = [];
let categories = [];
let cart = [];
let activeCategory = "all";

const grid = document.getElementById("productGrid");
const money = n => new Intl.NumberFormat("ar-EG").format(n) + " ج.م";

// حماية من إدخال HTML خبيث في أسماء/أوصاف المنتجات
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

// ===== تحميل البيانات من Supabase =====
async function loadData() {
  grid.innerHTML = `<p>جاري تحميل المنتجات...</p>`;

  const [catRes, prodRes] = await Promise.all([
    sb.from("categories").select("id, name, image_url").order("id"),
    sb.from("products")
      .select("id, name, description, price, category_id, image_url, stock, is_active")
      .eq("is_active", true)
      .order("id", { ascending: false })
  ]);

  if (catRes.error || prodRes.error) {
    console.error(catRes.error || prodRes.error);
    grid.innerHTML = `<p>حصلت مشكلة في تحميل المنتجات. حاول تاني بعد شوية.</p>`;
    return;
  }

  categories = catRes.data || [];
  products = prodRes.data || [];
  renderCategories();
  renderProducts();
}

// ===== الأقسام =====
function renderCategories() {
  const catGrid = document.getElementById("categoryGrid");
  const filter = document.getElementById("categoryFilter");

  const cards = categories.map(c => `
    <button class="category-card" data-category="${c.id}">
      <span class="cat-icon">${esc(c.name.charAt(0))}</span>
      <b>${esc(c.name)}</b>
      <small>تصفح ${esc(c.name)}</small>
    </button>`).join("");

  catGrid.innerHTML = `
    <button class="category-card active" data-category="all">
      <span class="cat-icon">▦</span><b>كل المنتجات</b><small>تصفح المتجر بالكامل</small>
    </button>` + cards;

  filter.innerHTML = `<option value="all">كل الأقسام</option>` +
    categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("");

  catGrid.querySelectorAll(".category-card").forEach(btn => btn.addEventListener("click", () => {
    catGrid.querySelectorAll(".category-card").forEach(x => x.classList.remove("active"));
    btn.classList.add("active");
    activeCategory = btn.dataset.category;
    filter.value = activeCategory;
    renderProducts();
    document.getElementById("products").scrollIntoView({ behavior: "smooth" });
  }));
}

// ===== المنتجات =====
function renderProducts() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  let list = products.filter(p =>
    (activeCategory === "all" || String(p.category_id) === String(activeCategory)) &&
    (p.name.toLowerCase().includes(q) || (p.description || "").toLowerCase().includes(q))
  );

  const sort = document.getElementById("sortFilter").value;
  if (sort === "low") list.sort((a, b) => a.price - b.price);
  if (sort === "high") list.sort((a, b) => b.price - a.price);

  document.getElementById("resultCount").textContent = `${list.length} منتجات`;

  if (!list.length) {
    grid.innerHTML = products.length
      ? `<p>لا توجد منتجات مطابقة للبحث.</p>`
      : `<p>لا توجد منتجات متاحة حاليًا. سيتم إضافتها قريبًا.</p>`;
    return;
  }

  grid.innerHTML = list.map(p => {
    const cat = categories.find(c => c.id === p.category_id);
    const soldOut = p.stock <= 0;
    const art = p.image_url
      ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">`
      : `<div class="phone-art"></div>`;
    return `
    <article class="product-card">
      <div class="product-image">${soldOut ? `<span class="badge">نفدت الكمية</span>` : ""}${art}</div>
      <div class="product-info">
        <span class="product-brand">${esc(cat ? cat.name : "")}</span>
        <h3>${esc(p.name)}</h3>
        <p class="specs">${esc(p.description || "")}</p>
        <div class="price">${money(p.price)}</div>
        <button class="add-btn" data-id="${p.id}" ${soldOut ? "disabled" : ""}>
          ${soldOut ? "غير متوفر" : "＋ أضف إلى السلة"}
        </button>
      </div>
    </article>`;
  }).join("");
}

// ===== السلة =====
function addToCart(id) {
  const p = products.find(x => x.id === id);
  if (!p || p.stock <= 0) return;
  const found = cart.find(x => x.id === id);
  if (found) {
    if (found.qty >= Math.min(p.stock, 20)) { alert("وصلت للحد الأقصى المتاح من المنتج ده."); return; }
    found.qty++;
  } else {
    cart.push({ id: p.id, name: p.name, price: p.price, qty: 1 });
  }
  renderCart();
  openCart();
}

function removeFromCart(id) {
  cart = cart.filter(p => p.id !== id);
  renderCart();
}

function renderCart() {
  document.getElementById("cartCount").textContent = cart.reduce((s, p) => s + p.qty, 0);
  document.getElementById("cartTotal").textContent = money(cart.reduce((s, p) => s + p.price * p.qty, 0));
  document.getElementById("cartItems").innerHTML = cart.length
    ? cart.map(p => `
      <div class="cart-line">
        <div><b>${esc(p.name)}</b><br><span>${p.qty} × ${money(p.price)}</span></div>
        <button data-remove="${p.id}">حذف</button>
      </div>`).join("")
    : `<p class="empty-cart">السلة فارغة حاليًا.</p>`;
}

function openCart() {
  document.getElementById("cartDrawer").classList.add("open");
  document.getElementById("overlay").classList.add("show");
}
function closeCart() {
  document.getElementById("cartDrawer").classList.remove("open");
  document.getElementById("overlay").classList.remove("show");
}

// ===== تسجيل الطلب =====
async function checkout() {
  const msg = document.getElementById("orderMsg");
  const btn = document.getElementById("checkoutBtn");
  const name = document.getElementById("customerName").value.trim();
  const phone = document.getElementById("customerPhone").value.trim();
  const address = document.getElementById("customerAddress").value.trim();

  msg.className = "order-msg";
  msg.textContent = "";

  if (!cart.length) { msg.classList.add("error"); msg.textContent = "السلة فارغة. أضف منتجًا أولًا."; return; }
  if (name.length < 3) { msg.classList.add("error"); msg.textContent = "اكتب اسمك بالكامل."; return; }
  if (!/^[0-9+\s-]{10,20}$/.test(phone)) { msg.classList.add("error"); msg.textContent = "اكتب رقم تليفون صحيح."; return; }
  if (address.length < 8) { msg.classList.add("error"); msg.textContent = "اكتب العنوان بالتفصيل."; return; }

  btn.disabled = true;
  btn.textContent = "جاري إرسال الطلب...";

  const { data, error } = await sb.rpc("place_order", {
    p_customer_name: name,
    p_phone: phone,
    p_address: address,
    p_items: cart.map(p => ({ product_id: p.id, quantity: p.qty }))
  });

  btn.disabled = false;
  btn.textContent = "تأكيد الطلب";

  if (error) {
    console.error(error);
    msg.classList.add("error");
    msg.textContent = error.message || "حصلت مشكلة، حاول تاني.";
    return;
  }

  msg.classList.add("success");
  msg.textContent = `تم تسجيل طلبك بنجاح ✅ رقم الطلب: ${data}. هنتواصل معاك قريبًا.`;
  cart = [];
  renderCart();
  document.getElementById("customerName").value = "";
  document.getElementById("customerPhone").value = "";
  document.getElementById("customerAddress").value = "";
}

// ===== الأحداث =====
grid.addEventListener("click", e => {
  const btn = e.target.closest(".add-btn");
  if (btn && !btn.disabled) addToCart(Number(btn.dataset.id));
});
document.getElementById("cartItems").addEventListener("click", e => {
  const btn = e.target.closest("[data-remove]");
  if (btn) removeFromCart(Number(btn.dataset.remove));
});
document.getElementById("openCart").addEventListener("click", openCart);
document.getElementById("closeCart").addEventListener("click", closeCart);
document.getElementById("overlay").addEventListener("click", closeCart);
document.getElementById("searchInput").addEventListener("input", renderProducts);
document.getElementById("sortFilter").addEventListener("change", renderProducts);
document.getElementById("categoryFilter").addEventListener("change", e => {
  activeCategory = e.target.value;
  document.querySelectorAll("#categoryGrid .category-card").forEach(x =>
    x.classList.toggle("active", x.dataset.category === activeCategory));
  renderProducts();
});
document.getElementById("menuBtn").addEventListener("click", () =>
  document.getElementById("mainNav").classList.toggle("show"));
document.getElementById("checkoutBtn").addEventListener("click", checkout);

// ===== التشغيل =====
renderCart();
loadData();

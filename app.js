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

const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  }[c]));

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("mobileZoneCart") || "[]");
    return Array.isArray(saved)
      ? saved.filter(p => p && p.id != null && Number(p.qty) > 0)
      : [];
  } catch {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem("mobileZoneCart", JSON.stringify(cart));
  } catch {}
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

  grid.innerHTML = Array.from({length:count}, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-box skeleton-img"></div>
      <div class="skeleton-box skeleton-line short"></div>
      <div class="skeleton-box skeleton-line"></div>
      <div class="skeleton-box skeleton-btn"></div>
    </div>
  `).join("");
}

function normalizeProduct(row, index) {
  const categoryName =
    row.categories?.name || row.category?.name || "";

  const brand =
    row.brand ||
    row.company ||
    (["Samsung","Apple","Xiaomi","OPPO","Infinix","Realme"].includes(categoryName)
      ? categoryName
      : "");

  const categoryText =
    `${categoryName} ${row.category || ""}`.toLowerCase();

  const isAccessory =
    /access|إكسسوار|اكسسوار/.test(categoryText) ||
    categoryName === "إكسسوارات";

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
  const endpoint =
    `${SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/products?select=*,categories(name)&order=id.asc`;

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

  return data
    .filter(p => p.is_active !== false)
    .map(normalizeProduct);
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
      </div>
    `;

    $("retryProductsBtn")?.addEventListener("click", initProducts);
    return;
  }

  const query =
    $("searchInput").value.trim().toLocaleLowerCase("ar");

  let list = products.filter(p => {
    const brandMatch =
      activeBrand === "all" ||
      p.brand.toLowerCase() === activeBrand.toLowerCase();

    const categoryMatch =
      activeCategory === "all" ||
      (activeCategory === "accessories" && p.category === "accessories");

    const searchMatch =
      !query ||
      [p.name,p.brand,p.specs].some(v =>
        v.toLocaleLowerCase("ar").includes(query)
      );

    return brandMatch && categoryMatch && searchMatch;
  });

  const sort = $("sortFilter").value;

  if (sort === "low") list.sort((a,b) => a.price-b.price);
  if (sort === "high") list.sort((a,b) => b.price-a.price);
  if (sort === "name") list.sort((a,b) => a.name.localeCompare(b.name,"ar"));

  $("resultCount").textContent = `${list.length} منتج`;

  if (!list.length) {
    grid.innerHTML = `
      <div class="state-box">
        <p>${products.length
          ? "لا توجد منتجات مطابقة للبحث أو الفلتر الحالي."
          : "لا توجد منتجات ظاهرة في المتجر حاليًا."}</p>
        <button class="retry-btn" id="resetFiltersBtn" type="button">
          عرض كل المنتجات
        </button>
      </div>
    `;

    $("resetFiltersBtn")?.addEventListener("click", resetFilters);
    return;
  }

  grid.innerHTML = list.map(p => {
    const image = p.imageUrl
      ? `<img src="${escapeHTML(p.imageUrl)}"
          alt="${escapeHTML(p.name)}"
          loading="lazy"
          decoding="async"
          onerror="this.style.display='none';this.nextElementSibling.hidden=false">
         <div class="phone-art" hidden></div>`
      : `<div class="phone-art"></div>`;

    const unavailable = p.stock <= 0;

    return `
      <article class="product-card">
        <div class="product-image">
          <span class="badge">${escapeHTML(p.tag)}</span>
          ${image}
        </div>

        <div class="product-info">
          <span class="product-brand">${escapeHTML(p.brand)}</span>

          <h3>${escapeHTML(p.name)}</h3>

          <p class="specs">${escapeHTML(p.specs)}</p>

          <div class="price">${money(p.price)}</div>

          <button
            class="add-btn"
            type="button"
            data-add-id="${escapeHTML(p.id)}"
            ${unavailable ? "disabled" : ""}
          >
            ${unavailable ? "غير متوفر حاليًا" : "＋ أضف إلى السلة"}
          </button>
        </div>
      </article>
    `;
  }).join("");
}

function resetFilters() {
  $("searchInput").value = "";
  $("brandFilter").value = "all";
  $("sortFilter").value = "featured";

  activeBrand = "all";
  activeCategory = "all";

  document.querySelectorAll(".category-card").forEach((b,i) => {
    b.classList.toggle("active",i===0);
  });

  renderProducts();
}

function addToCart(id, button) {
  const p = products.find(x => String(x.id) === String(id));

  if (!p || p.stock <= 0) return;

  const found = cart.find(x => String(x.id) === String(id));

  if (found) {
    if (found.qty >= p.stock) {
      return showToast("وصلت للكمية المتاحة في المخزن.");
    }

    found.qty++;
  } else {
    cart.push({...p,qty:1});
  }

  button.classList.add("added");
  button.textContent = "✓ تمت الإضافة";

  setTimeout(() => {
    if (button.isConnected) {
      button.classList.remove("added");
      button.textContent = "＋ أضف إلى السلة";
    }
  }, 850);

  saveCart();

  renderCart({
    animateTotal:true,
    bumpCount:true
  });

  showToast(`تمت إضافة ${p.name} إلى السلة`);
}

function changeQuantity(id, delta) {
  const item = cart.find(p => String(p.id) === String(id));

  if (!item) return;

  const product = products.find(p => String(p.id) === String(id));
  const max = product ? product.stock : item.qty;

  item.qty += delta;

  if (item.qty <= 0) {
    cart = cart.filter(p => String(p.id) !== String(id));
  } else if (item.qty > max) {
    item.qty = max;
    showToast("لا توجد كمية إضافية في المخزن.");
  }

  saveCart();
  renderCart({animateTotal:true});
}

function removeFromCart(id) {
  cart = cart.filter(p => String(p.id) !== String(id));

  saveCart();
  renderCart({animateTotal:true});

  showToast("تم حذف المنتج من السلة");
}

function renderCart({animateTotal=false,bumpCount=false}={}) {
  const count = cart.reduce((s,p)=>s+p.qty,0);
  const total = cart.reduce((s,p)=>s+p.price*p.qty,0);

  $("cartCount").textContent = count;
  $("cartTotal").textContent = money(total);

  if (bumpCount) {
    $("cartCount").animate(
      [
        {transform:"scale(1)"},
        {transform:"scale(1.35)"},
        {transform:"scale(1)"}
      ],
      {duration:280}
    );
  }

  if (animateTotal) {
    $("cartTotal").animate(
      [
        {transform:"scale(1)"},
        {transform:"scale(1.07)"},
        {transform:"scale(1)"}
      ],
      {duration:260}
    );
  }

  $("cartItems").innerHTML = cart.length
    ? cart.map(p => `
      <div class="cart-line" data-cart-row="${escapeHTML(p.id)}">
        <div>
          <b>${escapeHTML(p.name)}</b><br>
          <span>${money(p.price)} للقطعة</span>

          <div class="qty-controls">
            <button type="button" data-qty="-1" data-id="${escapeHTML(p.id)}" aria-label="تقليل الكمية">−</button>
            <b>${p.qty}</b>
            <button type="button" data-qty="1" data-id="${escapeHTML(p.id)}" aria-label="زيادة الكمية">+</button>
          </div>
        </div>

        <button type="button" data-remove-id="${escapeHTML(p.id)}">
          حذف
        </button>
      </div>
    `).join("")
    : `<p class="empty-cart">السلة فارغة حاليًا.</p>`;
}

function openCart() {
  $("cartDrawer").classList.add("open");
  $("overlay").classList.add("show");
  $("cartDrawer").setAttribute("aria-hidden","false");
  document.body.style.overflow="hidden";
}

function closeCart() {
  $("cartDrawer").classList.remove("open");
  $("overlay").classList.remove("show");
  $("cartDrawer").setAttribute("aria-hidden","true");
  document.body.style.overflow="";
}

function initTheme() {
  const saved = localStorage.getItem("mobileZoneTheme");

  if (saved === "dark") {
    document.body.classList.add("dark");
  }

  $("themeToggle").addEventListener("click", () => {
    document.body.classList.toggle("dark");

    localStorage.setItem(
      "mobileZoneTheme",
      document.body.classList.contains("dark") ? "dark" : "light"
    );
  });
}

grid.addEventListener("click", e => {
  const btn = e.target.closest("[data-add-id]");

  if (btn) {
    addToCart(btn.dataset.addId,btn);
  }
});

$("cartItems").addEventListener("click", e => {
  const remove = e.target.closest("[data-remove-id]");

  if (remove) {
    return removeFromCart(remove.dataset.removeId);
  }

  const qty = e.target.closest("[data-qty]");

  if (qty) {
    changeQuantity(
      qty.dataset.id,
      Number(qty.dataset.qty)
    );
  }
});

$("openCart").addEventListener("click",openCart);
$("closeCart").addEventListener("click",closeCart);
$("overlay").addEventListener("click",closeCart);

document.addEventListener("keydown",e => {
  if (e.key === "Escape") closeCart();
});

$("searchInput").addEventListener("input",renderProducts);

$("brandFilter").addEventListener("change",e => {
  activeBrand = e.target.value;
  activeCategory = "all";

  document.querySelectorAll(".category-card").forEach(b => {
    b.classList.remove("active");
  });

  renderProducts();
});

$("sortFilter").addEventListener("change",renderProducts);

document.querySelectorAll(".category-card").forEach(btn => {
  btn.addEventListener("click",() => {
    document.querySelectorAll(".category-card").forEach(x => {
      x.classList.remove("active");
    });

    btn.classList.add("active");

    activeBrand = btn.dataset.brand || "all";
    activeCategory = btn.dataset.category || "all";

    $("brandFilter").value = activeBrand;

    renderProducts();

    $("products").scrollIntoView({behavior:"smooth"});
  });
});

const menuBtn = $("menuBtn");
const mainNav = $("mainNav");

menuBtn.addEventListener("click",() => {
  const open = mainNav.classList.toggle("show");

  menuBtn.setAttribute("aria-expanded",String(open));
  menuBtn.textContent = open ? "✕" : "☰";
});

mainNav.querySelectorAll("a").forEach(a => {
  a.addEventListener("click",() => {
    mainNav.classList.remove("show");
    menuBtn.setAttribute("aria-expanded","false");
    menuBtn.textContent = "☰";
  });
});

window.addEventListener("scroll",() => {
  $("mainHeader").classList.toggle("scrolled",window.scrollY>24);
},{passive:true});

function initScrollReveal() {
  const items = document.querySelectorAll(".reveal-item");

  if (!("IntersectionObserver" in window)) {
    items.forEach(x => x.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }),
    {
      threshold:.12,
      rootMargin:"0px 0px -30px 0px"
    }
  );

  items.forEach(x => observer.observe(x));
}

$("checkoutBtn").addEventListener("click",() => {
  if (!cart.length) {
    return showToast("السلة فارغة. أضف منتجًا أولًا.");
  }

  if (!/^\d{10,15}$/.test(WHATSAPP_PHONE)) {
    return showToast("أضف رقم واتساب المحل في أعلى ملف app.js أولًا.");
  }

  const lines = cart.map(p =>
    `• ${p.name} × ${p.qty} = ${money(p.price*p.qty)}`
  ).join("\n");

  const total = money(
    cart.reduce((s,p)=>s+p.price*p.qty,0)
  );

  const message =
    `طلب جديد من MOBILE ZONE\n${lines}\nالإجمالي: ${total}\n\nيرجى تأكيد السعر والتوافر.`;

  window.open(
    `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(message)}`,
    "_blank",
    "noopener"
  );
});

async function initProducts() {
  isLoadingProducts = true;
  loadErrorMessage = "";

  renderProducts();

  try {
    products = await fetchProductsFromSupabase();
    loadErrorMessage = "";
  } catch(err) {
    products = [];
    loadErrorMessage =
      err?.message || "تعذر تحميل المنتجات من قاعدة البيانات.";
  } finally {
    cart = cart.filter(c =>
      products.some(p => String(p.id) === String(c.id))
    );

    cart = cart.map(c => ({
      ...products.find(p => String(p.id) === String(c.id)),
      qty:c.qty
    }));

    saveCart();

    isLoadingProducts = false;

    renderCart();
    renderProducts();
  }
}

initTheme();
initScrollReveal();
renderCart();
initProducts();

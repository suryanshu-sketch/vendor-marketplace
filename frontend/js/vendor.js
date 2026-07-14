const user = requireRole('vendor');
wireLogout();
wireNotifications();

if (user) {
  document.getElementById('welcomeHeading').textContent = `Marketplace — hi, ${user.fullName.split(' ')[0]}`;
}

let cart = {}; // productId -> { product, qty }

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// ---------- View switching ----------
const views = ['market', 'orders', 'analytics'];
function showView(name) {
  views.forEach(v => document.getElementById('view-' + v).style.display = v === name ? 'block' : 'none');
  document.querySelectorAll('.side-link').forEach(l => l.classList.toggle('active', l.dataset.view === name));
  if (name === 'market') loadMarket();
  if (name === 'orders') loadOrders();
  if (name === 'analytics') loadAnalytics();
}
document.querySelectorAll('.side-link').forEach(link => {
  link.addEventListener('click', (e) => { e.preventDefault(); showView(link.dataset.view); });
});

// ---------- Marketplace ----------
document.getElementById('applyFilters').addEventListener('click', loadMarket);
document.getElementById('searchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadMarket(); });

async function loadMarket() {
  const q = document.getElementById('searchInput').value.trim();
  const location = document.getElementById('locationInput').value.trim();
  const sort = document.getElementById('sortSelect').value;
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (location) params.set('location', location);
  if (sort) params.set('sort', sort);

  try {
    const products = await api('/products?' + params.toString());
    const grid = document.getElementById('marketGrid');
    if (!products.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="icon">🔍</div>No produce matches your search yet.</div>`;
      return;
    }
    grid.innerHTML = products.map(p => `
      <div class="crate-card">
        <div class="crate-top">
          ${p.imageEmoji}
          <span class="stock-tag ${p.quantity < 10 ? 'low' : ''}">${p.quantity} ${p.unit} left</span>
        </div>
        <div class="body">
          <div class="name">${escapeHtml(p.name)}</div>
          <div class="meta">${escapeHtml(p.farmerName)} · ${escapeHtml(p.location || 'Location not set')}</div>
          <div class="price-row"><span class="price">₹${p.price} <small>/ ${p.unit}</small></span></div>
          <div class="actions">
            <button class="btn btn-primary btn-block btn-sm" ${p.quantity < 1 ? 'disabled' : ''} onclick='addToCart(${JSON.stringify(p).replace(/'/g, "&apos;")})'>
              ${p.quantity < 1 ? 'Out of stock' : 'Add to cart'}
            </button>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Cart ----------
const cartToggle = document.getElementById('cartToggle');
const cartDrawer = document.getElementById('cartDrawer');
const drawerOverlay = document.getElementById('drawerOverlay');
const cartClose = document.getElementById('cartClose');

function openCart() { cartDrawer.classList.add('open'); drawerOverlay.classList.add('open'); renderCart(); }
function closeCart() { cartDrawer.classList.remove('open'); drawerOverlay.classList.remove('open'); }
cartToggle.addEventListener('click', openCart);
cartClose.addEventListener('click', closeCart);
drawerOverlay.addEventListener('click', closeCart);

function addToCart(product) {
  if (!cart[product.id]) cart[product.id] = { product, qty: 0 };
  if (cart[product.id].qty < product.quantity) cart[product.id].qty += 1;
  updateCartCount();
  toast(`Added ${product.name} to cart.`);
  if (cartDrawer.classList.contains('open')) renderCart();
}

function changeQty(id, delta) {
  const line = cart[id];
  if (!line) return;
  line.qty += delta;
  if (line.qty <= 0) delete cart[id];
  else if (line.qty > line.product.quantity) line.qty = line.product.quantity;
  updateCartCount();
  renderCart();
}

function updateCartCount() {
  const count = Object.values(cart).reduce((sum, l) => sum + l.qty, 0);
  document.getElementById('cartCount').textContent = count;
}

function renderCart() {
  const body = document.getElementById('cartBody');
  const lines = Object.values(cart);
  if (!lines.length) {
    body.innerHTML = `<div class="empty-state"><div class="icon">🧾</div>Your cart is empty. Add some produce from the marketplace.</div>`;
    document.getElementById('cartTotal').textContent = '₹0.00';
    return;
  }
  body.innerHTML = lines.map(l => `
    <div class="cart-line">
      <div>
        <div class="cl-name">${escapeHtml(l.product.name)}</div>
        <div class="cl-meta">₹${l.product.price} / ${l.product.unit} · ${escapeHtml(l.product.farmerName)}</div>
      </div>
      <div class="qty-stepper">
        <button onclick="changeQty('${l.product.id}', -1)">−</button>
        <span>${l.qty}</span>
        <button onclick="changeQty('${l.product.id}', 1)">+</button>
      </div>
    </div>
  `).join('');
  const total = lines.reduce((sum, l) => sum + l.qty * l.product.price, 0);
  document.getElementById('cartTotal').textContent = '₹' + total.toFixed(2);
}

document.getElementById('checkoutBtn').addEventListener('click', async () => {
  const lines = Object.values(cart);
  if (!lines.length) { toast('Your cart is empty.', 'error'); return; }
  try {
    await api('/orders', { method: 'POST', body: {
      items: lines.map(l => ({ productId: l.product.id, quantity: l.qty }))
    }});
    toast('Order placed! Farmers have been notified.');
    cart = {};
    updateCartCount();
    closeCart();
    loadMarket();
  } catch (err) { toast(err.message, 'error'); }
});

// ---------- Orders ----------
async function loadOrders() {
  try {
    const orders = await api('/orders');
    const el = document.getElementById('ordersTable');
    if (!orders.length) {
      el.innerHTML = `<div class="empty-state"><div class="icon">📦</div>No orders yet. Head to the marketplace to place your first one.</div>`;
      return;
    }
    el.innerHTML = `
      <table>
        <thead><tr><th>Farmer</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th></tr></thead>
        <tbody>
          ${orders.map(o => `
            <tr>
              <td>${escapeHtml(o.farmerName)}</td>
              <td>${o.items.map(i => `${i.quantity}× ${escapeHtml(i.name)}`).join(', ')}</td>
              <td class="mono">₹${o.total}</td>
              <td><span class="status-badge status-${o.status}">${o.status}</span></td>
              <td>${timeAgo(o.createdAt)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Analytics ----------
async function loadAnalytics() {
  try {
    const stats = await api('/analytics');
    document.getElementById('statOrders').textContent = stats.totalOrders;
    document.getElementById('statSpend').textContent = '₹' + stats.totalSpend.toLocaleString();
    const el = document.getElementById('spendBars');
    if (!stats.spendByFarmer.length) {
      el.innerHTML = `<div class="empty-state"><div class="icon">📈</div>No spending yet.</div>`;
      return;
    }
    const max = Math.max(...stats.spendByFarmer.map(d => d.total));
    el.innerHTML = stats.spendByFarmer.map(d => `
      <div class="bar-row">
        <div class="bar-label">${escapeHtml(d.name)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${(d.total / max) * 100}%"></div></div>
        <div class="bar-value">₹${d.total}</div>
      </div>
    `).join('');
  } catch (err) { toast(err.message, 'error'); }
}

// initial load
loadMarket();

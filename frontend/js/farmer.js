const user = requireRole('farmer');
wireLogout();
wireNotifications();

if (user) {
  document.getElementById('welcomeHeading').textContent = `Welcome back, ${user.fullName.split(' ')[0]}`;
}

// ---------- View switching ----------
const views = ['overview', 'listings', 'orders', 'analytics'];
function showView(name) {
  views.forEach(v => {
    document.getElementById('view-' + v).style.display = v === name ? 'block' : 'none';
  });
  document.querySelectorAll('.side-link').forEach(l => l.classList.toggle('active', l.dataset.view === name));
  if (name === 'listings') loadProducts();
  if (name === 'orders') loadOrders();
  if (name === 'analytics') loadAnalytics();
  if (name === 'overview') loadOverview();
}
document.querySelectorAll('.side-link').forEach(link => {
  link.addEventListener('click', (e) => { e.preventDefault(); showView(link.dataset.view); });
});
document.querySelectorAll('[data-view-jump]').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.viewJump));
});

// ---------- Overview ----------
async function loadOverview() {
  try {
    const stats = await api('/analytics');
    document.getElementById('statListings').textContent = stats.activeListings;
    document.getElementById('statLowStock').textContent = stats.lowStock;
    document.getElementById('statOrders').textContent = stats.totalOrders;
    document.getElementById('statRevenue').textContent = '₹' + stats.totalRevenue.toLocaleString();

    const orders = (await api('/orders')).slice(0, 6);
    document.getElementById('recentOrdersTable').innerHTML = renderOrdersTable(orders, false);
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Listings ----------
const productModal = document.getElementById('productModal');
const productForm = document.getElementById('productForm');
const productMsg = document.getElementById('productMsg');

document.getElementById('openAddProduct').addEventListener('click', () => openProductModal());
document.getElementById('productModalClose').addEventListener('click', () => productModal.classList.remove('open'));
productModal.addEventListener('click', (e) => { if (e.target === productModal) productModal.classList.remove('open'); });

function openProductModal(product = null) {
  productForm.reset();
  productMsg.className = 'form-msg'; productMsg.textContent = '';
  document.getElementById('productModalTitle').textContent = product ? 'Edit listing' : 'Add produce';
  document.getElementById('productSubmitBtn').textContent = product ? 'Save changes' : 'Add listing';
  productForm.id.value = product ? product.id : '';
  if (product) {
    productForm.name.value = product.name;
    productForm.category.value = product.category;
    productForm.imageEmoji.value = product.imageEmoji;
    productForm.price.value = product.price;
    productForm.unit.value = product.unit;
    productForm.quantity.value = product.quantity;
    productForm.location.value = product.location;
  }
  productModal.classList.add('open');
}

productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(productForm);
  const id = fd.get('id');
  const payload = {
    name: fd.get('name'), category: fd.get('category'), imageEmoji: fd.get('imageEmoji'),
    price: fd.get('price'), unit: fd.get('unit'), quantity: fd.get('quantity'), location: fd.get('location')
  };
  try {
    if (id) {
      await api(`/products/${id}`, { method: 'PUT', body: payload });
      toast('Listing updated.');
    } else {
      await api('/products', { method: 'POST', body: payload });
      toast('Listing added.');
    }
    productModal.classList.remove('open');
    loadProducts();
  } catch (err) {
    productMsg.className = 'form-msg error'; productMsg.textContent = err.message;
  }
});

async function loadProducts() {
  try {
    const products = await api('/products/mine');
    const grid = document.getElementById('productGrid');
    if (!products.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="icon">🧺</div>No listings yet. Add your first product to start selling.</div>`;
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
          <div class="meta">${escapeHtml(p.category)} · ${escapeHtml(p.location || 'No location set')}</div>
          <div class="price-row"><span class="price">₹${p.price} <small>/ ${p.unit}</small></span></div>
          <div class="actions" style="display:flex; gap:8px;">
            <button class="btn btn-ghost btn-sm" style="flex:1;" onclick='editProduct(${JSON.stringify(p).replace(/'/g, "&apos;")})'>Edit</button>
            <button class="btn btn-danger btn-sm" style="flex:1;" onclick="deleteProduct('${p.id}')">Remove</button>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) { toast(err.message, 'error'); }
}

function editProduct(p) { openProductModal(p); }

async function deleteProduct(id) {
  if (!confirm('Remove this listing? Vendors will no longer see it.')) return;
  try {
    await api(`/products/${id}`, { method: 'DELETE' });
    toast('Listing removed.');
    loadProducts();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Orders ----------
function renderOrdersTable(orders, withActions = true) {
  if (!orders.length) {
    return `<div class="empty-state"><div class="icon">📦</div>No orders yet. Once a vendor buys, it'll show up here.</div>`;
  }
  return `
    <table>
      <thead><tr><th>Vendor</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th>${withActions ? '<th></th>' : ''}</tr></thead>
      <tbody>
        ${orders.map(o => `
          <tr>
            <td>${escapeHtml(o.vendorName)}</td>
            <td>${o.items.map(i => `${i.quantity}× ${escapeHtml(i.name)}`).join(', ')}</td>
            <td class="mono">₹${o.total}</td>
            <td><span class="status-badge status-${o.status}">${o.status}</span></td>
            <td>${timeAgo(o.createdAt)}</td>
            ${withActions ? `<td>${renderStatusSelect(o)}</td>` : ''}
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderStatusSelect(o) {
  const options = ['Pending', 'Accepted', 'Shipped', 'Completed', 'Cancelled'];
  return `<select class="status-select" onchange="updateOrderStatus('${o.id}', this.value)">
    ${options.map(s => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
  </select>`;
}

async function updateOrderStatus(id, status) {
  try {
    await api(`/orders/${id}/status`, { method: 'PUT', body: { status } });
    toast(`Order marked ${status}.`);
    loadOrders();
  } catch (err) { toast(err.message, 'error'); }
}

async function loadOrders() {
  try {
    const orders = await api('/orders');
    document.getElementById('ordersTable').innerHTML = renderOrdersTable(orders, true);
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Analytics ----------
async function loadAnalytics() {
  try {
    const stats = await api('/analytics');
    const demandEl = document.getElementById('demandBars');
    if (!stats.demandByProduct.length) {
      demandEl.innerHTML = `<div class="empty-state"><div class="icon">📈</div>No sales data yet.</div>`;
    } else {
      const max = Math.max(...stats.demandByProduct.map(d => d.qty));
      demandEl.innerHTML = stats.demandByProduct.map(d => `
        <div class="bar-row">
          <div class="bar-label">${escapeHtml(d.name)}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${(d.qty / max) * 100}%"></div></div>
          <div class="bar-value">${d.qty}</div>
        </div>
      `).join('');
    }

    const statusEl = document.getElementById('statusBars');
    const entries = Object.entries(stats.statusCounts);
    const maxS = Math.max(1, ...entries.map(([, v]) => v));
    statusEl.innerHTML = entries.map(([status, count]) => `
      <div class="bar-row">
        <div class="bar-label">${status}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${(count / maxS) * 100}%; background:var(--crate);"></div></div>
        <div class="bar-value">${count}</div>
      </div>
    `).join('');
  } catch (err) { toast(err.message, 'error'); }
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// initial load
loadOverview();

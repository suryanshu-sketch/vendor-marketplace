// ============ API helper ============
const API_BASE = '/api';

function getToken() { return localStorage.getItem('pr_token'); }
function getUser() {
  try { return JSON.parse(localStorage.getItem('pr_user') || 'null'); }
  catch { return null; }
}
function setSession(token, user) {
  localStorage.setItem('pr_token', token);
  localStorage.setItem('pr_user', JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem('pr_token');
  localStorage.removeItem('pr_user');
}

async function api(path, options = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data;
  try { data = await res.json(); } catch { data = {}; }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// ============ Toasts ============
function toast(message, type = 'info') {
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' error' : '');
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

// ============ Auth modal (used on index.html) ============
function initAuthModal() {
  const overlay = document.getElementById('authModal');
  if (!overlay) return;

  const openBtns = document.querySelectorAll('[data-open-auth]');
  const closeBtn = document.getElementById('authClose');
  const tabLogin = document.getElementById('tabLogin');
  const tabSignup = document.getElementById('tabSignup');
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const msg = document.getElementById('authMsg');

  function showTab(tab) {
    msg.className = 'form-msg';
    msg.textContent = '';
    if (tab === 'login') {
      tabLogin.classList.add('active'); tabSignup.classList.remove('active');
      loginForm.style.display = 'block'; signupForm.style.display = 'none';
    } else {
      tabSignup.classList.add('active'); tabLogin.classList.remove('active');
      signupForm.style.display = 'block'; loginForm.style.display = 'none';
    }
  }

  openBtns.forEach(btn => btn.addEventListener('click', () => {
    overlay.classList.add('open');
    const defaultTab = btn.getAttribute('data-open-auth') || 'login';
    showTab(defaultTab);
    const presetRole = btn.getAttribute('data-role');
    if (presetRole) {
      const radio = signupForm.querySelector(`input[value="${presetRole}"]`);
      if (radio) radio.checked = true;
    }
  }));

  closeBtn.addEventListener('click', () => overlay.classList.remove('open'));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('open'); });

  tabLogin.addEventListener('click', () => showTab('login'));
  tabSignup.addEventListener('click', () => showTab('signup'));

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg'; msg.textContent = '';
    const fd = new FormData(loginForm);
    try {
      const data = await api('/auth/login', { method: 'POST', body: {
        email: fd.get('email'), password: fd.get('password')
      }});
      setSession(data.token, data.user);
      window.location.href = data.user.role === 'farmer' ? 'farmer.html' : 'vendor.html';
    } catch (err) {
      msg.className = 'form-msg error'; msg.textContent = err.message;
    }
  });

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg'; msg.textContent = '';
    const fd = new FormData(signupForm);
    try {
      const data = await api('/auth/signup', { method: 'POST', body: {
        fullName: fd.get('fullName'),
        email: fd.get('email'),
        password: fd.get('password'),
        role: fd.get('role'),
        location: fd.get('location')
      }});
      setSession(data.token, data.user);
      window.location.href = data.user.role === 'farmer' ? 'farmer.html' : 'vendor.html';
    } catch (err) {
      msg.className = 'form-msg error'; msg.textContent = err.message;
    }
  });
}

// ============ Dashboard guard + topbar wiring ============
function requireRole(role) {
  const user = getUser();
  if (!user || !getToken()) { window.location.href = 'index.html'; return null; }
  if (user.role !== role) { window.location.href = user.role === 'farmer' ? 'farmer.html' : 'vendor.html'; return null; }
  return user;
}

function wireLogout() {
  const btn = document.getElementById('logoutBtn');
  if (btn) btn.addEventListener('click', () => { clearSession(); window.location.href = 'index.html'; });
}

function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  return Math.floor(diff / 86400) + 'd ago';
}

async function wireNotifications() {
  const bell = document.getElementById('notifBell');
  const dropdown = document.getElementById('notifDropdown');
  const dot = document.getElementById('notifDot');
  if (!bell) return;

  async function load() {
    try {
      const items = await api('/notifications');
      dropdown.innerHTML = items.length
        ? items.slice(0, 8).map(n => `<div class="notif-item">${n.message}<div class="time">${timeAgo(n.createdAt)}</div></div>`).join('')
        : `<div class="notif-item">No notifications yet.</div>`;
      dot.style.display = items.some(n => !n.read) ? 'block' : 'none';
    } catch (e) { /* silent */ }
  }

  bell.addEventListener('click', () => {
    dropdown.classList.toggle('open');
    if (dropdown.classList.contains('open')) load();
  });
  document.addEventListener('click', (e) => {
    if (!bell.contains(e.target)) dropdown.classList.remove('open');
  });

  load();
}

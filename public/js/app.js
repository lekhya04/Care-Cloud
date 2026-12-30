// Shared helpers for every Care Cloud page.
function token() { return localStorage.getItem('cc_token'); }

async function api(path, options) {
  options = options || {};
  const headers = { 'Content-Type': 'application/json' };
  if (token()) headers.Authorization = 'Bearer ' + token();
  const res = await fetch('/api' + path, {
    method: options.method || 'GET',
    headers: headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }
  if (res.status === 401 && token()) { logout(); }
  if (!res.ok) { const err = new Error(data.error || 'Something went wrong.'); err.data = data; err.status = res.status; throw err; }
  return data;
}

function logout() { localStorage.removeItem('cc_token'); localStorage.removeItem('cc_user'); location.href = '/login.html'; }

function show(el, text, ok) { el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'error'); }

// Coloured label for a prescription: pending, partly dispensed or dispensed.
function statusBadge(status) {
  return '<span class="badge ' + esc(status).replace(' ', '-') + '">' + esc(status) + '</span>';
}

function esc(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }

// Put the header on a logged-in page; send the person to login if there is no token.
// Pass the roles allowed on this page; anyone else sees "Access denied".
async function guard(roles) {
  if (!token()) { location.href = '/login.html'; return null; }
  let me;
  try { me = await api('/me'); } catch (e) { return null; }
  document.body.insertAdjacentHTML('afterbegin',
    '<header><p class="brand">Care Cloud</p><span>' + esc(me.user.name) + ' (' + esc(me.user.role) + ') ' +
    '<a href="/dashboard.html">Home</a><a href="#" id="logout">Log out</a></span></header>');
  document.getElementById('logout').onclick = function (e) { e.preventDefault(); logout(); };
  if (roles && !roles.includes(me.user.role)) {
    document.querySelector('main').innerHTML = '<div class="card"><h1>Access denied</h1><p>This page is not for your role.</p><a class="btn" href="/dashboard.html">Back to my home</a></div>';
    return null;
  }
  return me;
}

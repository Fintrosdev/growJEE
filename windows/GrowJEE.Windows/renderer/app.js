/* global gj */
let store = null;
let selectedMinutes = 25;
let focusEndAt = null;
let focusTicker = null;

// ---------- small helpers ----------
function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return [...root.querySelectorAll(sel)]; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function fmtSec(total) {
  total = Math.max(0, Math.round(total));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}
function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}
function fmtDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' });
}
let toastTimer = null;
function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------- navigation ----------
function showPage(name) {
  $all('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === name));
  $all('.page').forEach(p => p.classList.toggle('active', p.id === `page-${name}`));
  if (name === 'dashboard') refreshDashboard();
  if (name === 'screentime') refreshScreenTime();
  if (name === 'focus') refreshFocusPage();
  if (name === 'settings') refreshSettings();
}
$all('.nav-item').forEach(n => n.addEventListener('click', () => showPage(n.dataset.page)));

// ---------- chart ----------
function drawBarChart(canvas, points) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 400, h = canvas.clientHeight || 160;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const max = Math.max(1, ...points.map(p => p.v));
  const padL = 6, padR = 6, padB = 20, padT = 10;
  const innerW = w - padL - padR, innerH = h - padT - padB;
  const bw = innerW / points.length;
  points.forEach((p, i) => {
    const bh = Math.max(2, (p.v / max) * innerH);
    const x = padL + i * bw + bw * 0.22;
    const barW = bw * 0.56;
    const y = padT + innerH - bh;
    const grad = ctx.createLinearGradient(0, y, 0, y + bh);
    grad.addColorStop(0, '#4df2e4');
    grad.addColorStop(1, '#4df2e433');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, barW, bh);
    ctx.fillStyle = '#8a94ab';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p.label, x + barW / 2, h - 6);
  });
}

// ---------- dashboard ----------
async function refreshDashboard() {
  const [today, range, sessions, s] = await Promise.all([
    gj.screenTimeToday(), gj.screenTimeRange(7), gj.focusSessions(), gj.focusStatus(),
  ]);
  const todayTotal = Object.values(today).reduce((a, b) => a + b, 0);
  const completedSessions = sessions.filter(x => x.completed).length;
  const d = store || await gj.getStore();
  const blockedSites = d.siteBlockList.filter(x => x.blocked).length;
  const blockedApps = d.appBlockList.filter(x => x.blocked).length;

  $('#dashStats').innerHTML = [
    ['Screen time today', fmtSec(todayTotal), ''],
    ['Focus sessions logged', String(sessions.length), `${completedSessions} completed`],
    ['Sites blocked', String(blockedSites), 'permanent'],
    ['Apps blocked', String(blockedApps), 'permanent'],
  ].map(([label, val, sub]) => `
    <div class="card"><h2>${esc(label)}</h2><div class="metric">${esc(val)}${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>
  `).join('');

  drawBarChart($('#dashChart'), range.map(r => ({ label: fmtDay(r.day), v: r.totalSeconds })));

  $('#dashSessions').innerHTML = sessions.length ? sessions.slice(0, 6).map(sessionRow).join('')
    : '<div class="empty">No focus sessions yet — start one from the Focus Timer tab.</div>';
}
function sessionRow(sess) {
  const mins = Math.round((sess.end - sess.start) / 60000);
  const date = new Date(sess.start).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<div class="list-item">
    <div class="name">${esc(date)}<small>${mins} min · planned ${sess.plannedMin} min</small></div>
    <span class="badge ${sess.completed ? 'on' : 'warn'}">${sess.completed ? 'Completed' : 'Ended early'}</span>
  </div>`;
}

// ---------- focus ----------
const RING_CIRC = 2 * Math.PI * 88;
function setRing(fraction, label, state) {
  $('#ringFg').style.strokeDashoffset = String(RING_CIRC * (1 - fraction));
  $('#ringTime').textContent = label;
  $('#ringState').textContent = state;
}
function stopTicker() { if (focusTicker) clearInterval(focusTicker); focusTicker = null; }

function tickFocus() {
  if (!focusEndAt) return;
  const remaining = (focusEndAt - Date.now()) / 1000;
  if (remaining <= 0) {
    stopTicker();
    focusEndAt = null;
    setRing(0, '00:00', 'Done');
    $('#focusStartBtn').style.display = '';
    $('#focusStopBtn').style.display = 'none';
    refreshDashboard();
    return;
  }
  const total = selectedMinutes * 60;
  setRing(1 - remaining / total, fmtClock(remaining), 'Focusing…');
}

async function refreshFocusPage() {
  renderExtraLists();
  const status = await gj.focusStatus();
  if (status.active) {
    selectedMinutes = status.plannedMin;
    focusEndAt = status.end;
    $('#focusStartBtn').style.display = 'none';
    $('#focusStopBtn').style.display = '';
    stopTicker();
    focusTicker = setInterval(tickFocus, 1000);
    tickFocus();
  } else {
    focusEndAt = null;
    stopTicker();
    $('#focusStartBtn').style.display = '';
    $('#focusStopBtn').style.display = 'none';
    setRing(0, `${String(selectedMinutes).padStart(2,'0')}:00`, 'Ready');
  }
}
$all('.chip', $('#durationChips')).forEach(chip => {
  chip.addEventListener('click', () => {
    if ($('#focusStopBtn').style.display !== 'none' && focusEndAt) return; // mid-session
    selectedMinutes = Number(chip.dataset.min);
    $all('.chip', $('#durationChips')).forEach(c => c.classList.toggle('active', c === chip));
    setRing(0, `${String(selectedMinutes).padStart(2,'0')}:00`, 'Ready');
  });
});
$('.chip[data-min="25"]')?.classList.add('active');

$('#focusStartBtn').addEventListener('click', async () => {
  try {
    const status = await gj.focusStart(selectedMinutes);
    focusEndAt = status.end;
    $('#focusStartBtn').style.display = 'none';
    $('#focusStopBtn').style.display = '';
    stopTicker();
    focusTicker = setInterval(tickFocus, 1000);
    tickFocus();
    showToast(`Focus session started — ${selectedMinutes} min`);
  } catch (e) {
    showToast(e.message || 'Could not start the session.');
  }
});
$('#focusStopBtn').addEventListener('click', async () => {
  await gj.focusStop();
  focusEndAt = null;
  stopTicker();
  setRing(0, `${String(selectedMinutes).padStart(2,'0')}:00`, 'Ready');
  $('#focusStartBtn').style.display = '';
  $('#focusStopBtn').style.display = 'none';
  showToast('Focus session ended');
  refreshDashboard();
});

function renderExtraLists() {
  const d = store;
  if (!d) return;
  $('#extraSiteList').innerHTML = (d.focusBlockExtra.sites || []).map(s => `
    <div class="list-item"><div class="name">${esc(s)}</div>
      <button class="btn danger" data-remove-extra-site="${esc(s)}">Remove</button></div>
  `).join('') || '<div class="empty">No focus-only sites yet.</div>';
  $('#extraAppList').innerHTML = (d.focusBlockExtra.apps || []).map(a => `
    <div class="list-item"><div class="name">${esc(a)}</div>
      <button class="btn danger" data-remove-extra-app="${esc(a)}">Remove</button></div>
  `).join('') || '<div class="empty">No focus-only apps yet.</div>';
}
$('#extraSiteAdd').addEventListener('click', async () => {
  const v = $('#extraSiteInput').value.trim().toLowerCase();
  if (!v) return;
  store.focusBlockExtra = await gj.addExtraSite(v);
  $('#extraSiteInput').value = '';
  renderExtraLists();
});
$('#extraAppAdd').addEventListener('click', async () => {
  const v = $('#extraAppInput').value.trim();
  if (!v) return;
  store.focusBlockExtra = await gj.addExtraApp(v);
  $('#extraAppInput').value = '';
  renderExtraLists();
});
document.addEventListener('click', async e => {
  const rs = e.target.dataset.removeExtraSite, ra = e.target.dataset.removeExtraApp;
  if (rs) { store.focusBlockExtra = await gj.removeExtraSite(rs); renderExtraLists(); }
  if (ra) { store.focusBlockExtra = await gj.removeExtraApp(ra); renderExtraLists(); }
});

// ---------- sites ----------
function renderSiteList() {
  const d = store;
  $('#siteList').innerHTML = d.siteBlockList.length ? d.siteBlockList.map(s => `
    <div class="list-item">
      <div class="name">${esc(s.domain)}</div>
      <div class="row">
        <span class="badge ${s.blocked ? 'on' : 'off'}">${s.blocked ? 'Blocked' : 'Allowed'}</span>
        <label class="switch"><input type="checkbox" data-toggle-site="${esc(s.domain)}" ${s.blocked ? 'checked' : ''}><span class="track"></span><span class="thumb"></span></label>
        <button class="btn danger" data-remove-site="${esc(s.domain)}">Remove</button>
      </div>
    </div>
  `).join('') : '<div class="empty">No sites added yet.</div>';
}
$('#siteAdd').addEventListener('click', async () => {
  const v = $('#siteInput').value.trim();
  if (!v) return;
  store.siteBlockList = await gj.addSite(v);
  $('#siteInput').value = '';
  renderSiteList();
  refreshHostsStatus();
});
document.addEventListener('change', async e => {
  const t = e.target.dataset.toggleSite;
  if (t) { store.siteBlockList = await gj.toggleSite(t); renderSiteList(); refreshHostsStatus(); }
  const a = e.target.dataset.toggleApp;
  if (a) { store.appBlockList = await gj.toggleApp(a); renderAppList(); }
});
document.addEventListener('click', async e => {
  const rs = e.target.dataset.removeSite;
  if (rs) { store.siteBlockList = await gj.removeSite(rs); renderSiteList(); }
  const ra = e.target.dataset.removeApp;
  if (ra) { store.appBlockList = await gj.removeApp(ra); renderAppList(); }
});

// ---------- apps ----------
function renderAppList() {
  const d = store;
  $('#appList').innerHTML = d.appBlockList.length ? d.appBlockList.map(a => `
    <div class="list-item">
      <div class="name">${esc(a.name)}<small>matched as ${esc(a.name)}.exe</small></div>
      <div class="row">
        <span class="badge ${a.blocked ? 'on' : 'off'}">${a.blocked ? 'Blocked' : 'Allowed'}</span>
        <label class="switch"><input type="checkbox" data-toggle-app="${esc(a.name)}" ${a.blocked ? 'checked' : ''}><span class="track"></span><span class="thumb"></span></label>
        <button class="btn danger" data-remove-app="${esc(a.name)}">Remove</button>
      </div>
    </div>
  `).join('') : '<div class="empty">No apps added yet.</div>';
}
$('#appAdd').addEventListener('click', async () => {
  const v = $('#appInput').value.trim();
  if (!v) return;
  store.appBlockList = await gj.addApp(v);
  $('#appInput').value = '';
  renderAppList();
});

// ---------- screen time ----------
async function refreshScreenTime() {
  const [range, today] = await Promise.all([gj.screenTimeRange(7), gj.screenTimeToday()]);
  drawBarChart($('#stChart'), range.map(r => ({ label: fmtDay(r.day), v: r.totalSeconds })));
  const rows = Object.entries(today).sort((a, b) => b[1] - a[1]);
  $('#stToday').innerHTML = rows.length ? rows.map(([name, sec]) => `
    <div class="list-item"><div class="name">${esc(name)}</div><span class="hint">${fmtSec(sec)}</span></div>
  `).join('') : '<div class="empty">No screen time recorded yet today.</div>';
}

// ---------- settings ----------
function refreshSettings() {
  $('#setLaunchMin').checked = !!store.settings.launchMinimized;
  $('#setFlushDns').checked = !!store.settings.flushDnsOnChange;
}
$('#setLaunchMin').addEventListener('change', async e => {
  store.settings = await gj.updateSettings({ launchMinimized: e.target.checked });
});
$('#setFlushDns').addEventListener('change', async e => {
  store.settings = await gj.updateSettings({ flushDnsOnChange: e.target.checked });
});

// ---------- permissions status ----------
async function refreshHostsStatus() {
  const r = await gj.hostsOk();
  const el = $('#hostsStatus');
  el.innerHTML = r.ok
    ? `<span class="dot-ok">●</span> Admin access OK`
    : `<span class="dot-bad">●</span> Not running as Administrator`;
  $('#hostsPathHint').textContent = r.ok
    ? 'Running with the permissions needed to block sites and apps.'
    : (r.error || 'Right-click the app and choose "Run as administrator", or reinstall — the installer requests this automatically.');
}

// ---------- boot ----------
gj.onAppBlocked(name => showToast(`Closed ${name} — it's on your block list`));

(async function init() {
  store = await gj.getStore();
  renderSiteList();
  renderAppList();
  refreshHostsStatus();
  await refreshDashboard();
  await refreshFocusPage();
})();

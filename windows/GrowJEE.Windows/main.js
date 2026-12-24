const { app, BrowserWindow, ipcMain, Tray, Menu, shell, nativeImage } = require('electron');
const path = require('path');
const { Store } = require('./src/store');
const hostsBlock = require('./src/hostsBlock');
const { ProcessWatcher } = require('./src/processWatch');
const { ScreenTimeTracker } = require('./src/screenTime');
const { FocusSession } = require('./src/focusSession');
const { Cloud } = require('./src/cloud');

let mainWindow = null;
let tray = null;

const store = new Store(path.join(app.getPath('userData'), 'store.json'));
const processWatcher = new ProcessWatcher(name => {
  mainWindow?.webContents.send('app-blocked', name);
});
const screenTime = new ScreenTimeTracker(store);

function permanentBlockedSites() {
  return store.get().siteBlockList.filter(s => s.blocked).map(s => s.domain);
}
function permanentBlockedApps() {
  return store.get().appBlockList.filter(a => a.blocked).map(a => a.name);
}

/** The one place that decides "what should be blocked right now" and applies it. */
async function recompute() {
  const d = store.get();
  const sites = new Set(permanentBlockedSites());
  const apps = new Set(permanentBlockedApps());
  if (focusSession.isActive()) {
    (d.focusBlockExtra.sites || []).forEach(s => sites.add(s));
    (d.focusBlockExtra.apps || []).forEach(a => apps.add(a));
  }
  let hostsError = null;
  try {
    hostsBlock.applyBlockedDomains([...sites]);
    if (d.settings.flushDnsOnChange) await hostsBlock.flushDns();
  } catch (e) {
    hostsError = e.message;
  }
  processWatcher.setBlockedNames([...apps]);
  if (apps.size) processWatcher.start(); else processWatcher.stop();
  return { sites: [...sites], apps: [...apps], hostsError };
}

const cloud = new Cloud(store);

// When a focus run ends, push the minutes into the web app's study log
// (so XP / streak / missions move on web too). Under 30s is ignored.
const focusSession = new FocusSession(store, recompute, async ({ finished, completed, doneMin }) => {
  let result = { skipped: true };
  if (doneMin * 60 >= 30) {
    const m = finished.meta || {};
    result = await cloud.logStudy({
      subject: m.subject, chapter: m.chapter, type: m.type,
      minutes: completed ? finished.plannedMin : doneMin,
      notes: completed ? 'Focus Mode run (Windows app)' : 'Focus Mode run, ended early (Windows app)',
    });
  }
  mainWindow?.webContents.send('focus-ended', { completed, minutes: Math.round(doneMin), result });
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 920,
    minHeight: 600,
    backgroundColor: '#04060b',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#04060b', symbolColor: '#8a94ab', height: 40 },
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('close', e => {
    if (!app.isQuitting && store.get().settings.launchMinimized) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.ico'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('GrowJEE Focus');
  const menu = Menu.buildFromTemplate([
    { label: 'Open GrowJEE Focus', click: () => { mainWindow.show(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => mainWindow.show());
}

app.whenReady().then(async () => {
  createWindow();
  createTray();
  await recompute(); // apply whatever was permanently blocked from a previous run
  screenTime.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => { app.isQuitting = true; });
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ---------- IPC ----------

ipcMain.handle('store:get', () => store.get());

ipcMain.handle('settings:update', (e, patch) => {
  store.set({ settings: { ...store.get().settings, ...patch } });
  return store.get().settings;
});

ipcMain.handle('sites:add', async (e, domain) => {
  const d = store.get();
  const clean = String(domain).trim().toLowerCase();
  if (clean && !d.siteBlockList.some(s => s.domain === clean)) {
    d.siteBlockList.push({ domain: clean, blocked: true });
    store.save();
    await recompute();
  }
  return d.siteBlockList;
});

ipcMain.handle('sites:remove', async (e, domain) => {
  const d = store.get();
  d.siteBlockList = d.siteBlockList.filter(s => s.domain !== domain);
  store.save();
  await recompute();
  return d.siteBlockList;
});

ipcMain.handle('sites:toggle', async (e, domain) => {
  const d = store.get();
  const row = d.siteBlockList.find(s => s.domain === domain);
  if (row) row.blocked = !row.blocked;
  store.save();
  await recompute();
  return d.siteBlockList;
});

ipcMain.handle('apps:add', async (e, name) => {
  const d = store.get();
  const clean = String(name).trim().replace(/\.exe$/i, '');
  if (clean && !d.appBlockList.some(a => a.name.toLowerCase() === clean.toLowerCase())) {
    d.appBlockList.push({ name: clean, blocked: true });
    store.save();
    await recompute();
  }
  return d.appBlockList;
});

ipcMain.handle('apps:remove', async (e, name) => {
  const d = store.get();
  d.appBlockList = d.appBlockList.filter(a => a.name !== name);
  store.save();
  await recompute();
  return d.appBlockList;
});

ipcMain.handle('apps:toggle', async (e, name) => {
  const d = store.get();
  const row = d.appBlockList.find(a => a.name === name);
  if (row) row.blocked = !row.blocked;
  store.save();
  await recompute();
  return d.appBlockList;
});

ipcMain.handle('focusExtra:addSite', async (e, domain) => {
  const d = store.get();
  const clean = String(domain).trim().toLowerCase();
  if (clean) d.focusBlockExtra.sites = [...new Set([...(d.focusBlockExtra.sites || []), clean])];
  store.save();
  if (focusSession.isActive()) await recompute();
  return d.focusBlockExtra;
});
ipcMain.handle('focusExtra:removeSite', async (e, domain) => {
  const d = store.get();
  d.focusBlockExtra.sites = (d.focusBlockExtra.sites || []).filter(s => s !== domain);
  store.save();
  if (focusSession.isActive()) await recompute();
  return d.focusBlockExtra;
});
ipcMain.handle('focusExtra:addApp', async (e, name) => {
  const d = store.get();
  const clean = String(name).trim().replace(/\.exe$/i, '');
  if (clean) d.focusBlockExtra.apps = [...new Set([...(d.focusBlockExtra.apps || []), clean])];
  store.save();
  if (focusSession.isActive()) await recompute();
  return d.focusBlockExtra;
});
ipcMain.handle('focusExtra:removeApp', async (e, name) => {
  const d = store.get();
  d.focusBlockExtra.apps = (d.focusBlockExtra.apps || []).filter(a => a !== name);
  store.save();
  if (focusSession.isActive()) await recompute();
  return d.focusBlockExtra;
});

ipcMain.handle('focus:start', async (e, minutes, meta) => {
  return focusSession.start(Math.max(1, Math.min(480, Math.round(minutes))), meta || {});
});

ipcMain.handle('cloud:status', () => cloud.status());
ipcMain.handle('cloud:signIn', (e, email, pw) => cloud.signIn(String(email).trim(), String(pw)).catch(err => ({ error: err.message })));
ipcMain.handle('cloud:signOut', () => cloud.signOut());
ipcMain.handle('cloud:sync', () => cloud.sync());
ipcMain.handle('focus:stop', async () => focusSession.stop());
ipcMain.handle('focus:status', () => focusSession.status());
ipcMain.handle('focus:sessions', () => focusSession.recentSessions());

ipcMain.handle('screentime:today', () => screenTime.getDay());
ipcMain.handle('screentime:range', (e, days) => screenTime.getRange(days || 7));

ipcMain.handle('system:hostsOk', () => {
  try {
    hostsBlock.currentlyBlocked();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('shell:openExternal', (e, url) => shell.openExternal(url));

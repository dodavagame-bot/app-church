'use strict';
const { app, BrowserWindow, ipcMain, screen, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const oauth = require('./oauth-manager');

// Bind official Windows 11 taskbar identity
app.setAppUserModelId('org.graceandmercy.tampa.appchurch');

// --- FIX (v2.0.0 black-screen): robust HTML resolution ---------------------
// The v2.0.0 release build shipped an app.asar WITHOUT "app church.html",
// and the old two-candidate lookup (asar dir, then one level up = resources/)
// never matched any file in the installed layout, so loadFile() failed with
// ERR_FILE_NOT_FOUND and the frameless window rendered its near-black
// backgroundColor forever. We now probe every real install layout, in order:
//   1. resources/            (electron-builder extraResources copy)
//   2. beside main.js        (inside app.asar, if packaged there)
//   3. one level up          (repo layout: desktop/ -> project root)
//   4. beside the executable (loose-file layout shipped in the release zip)
const HTML_CANDIDATES = [
  path.join(process.resourcesPath || __dirname, 'app church.html'),
  path.join(__dirname, 'app church.html'),
  path.join(__dirname, '..', 'app church.html'),
  path.join(path.dirname(process.execPath), 'app church.html'),
  path.join(process.cwd(), 'app church.html')
];
const HTML_FILE = HTML_CANDIDATES.find(c => { try { return fs.existsSync(c); } catch (e) { return false; } })
  || HTML_CANDIDATES[0];

function loadAppHtml(win, search) {
  const opts = search ? { search } : undefined;
  const fail = (err) => {
    console.error('[AppChurch] Failed to load UI:', err && err.message ? err.message : err);
    console.error('[AppChurch] Tried:', HTML_CANDIDATES.join(' | '));
    const tried = HTML_CANDIDATES.map(c => '<li>' + c.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</li>').join('');
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
      '<!doctype html><html><body style="background:#111116;color:#f3e9d2;font-family:Segoe UI,Arial,sans-serif;padding:40px;">' +
      '<h1 style="color:#e6b86a;">App Church could not find its interface file</h1>' +
      '<p>The file <b>app church.html</b> was not found, so the app cannot start. ' +
      'Please re-extract the full App-Church zip (keep all files together in one folder) and launch again.</p>' +
      '<p>Searched these locations:</p><ul>' + tried + '</ul></body></html>'));
  };
  win.webContents.once('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3) fail(new Error(desc + ' (' + code + ') ' + url));
  });
  win.loadFile(HTML_FILE, opts).catch(fail);
}

const ICON_FILE = fs.existsSync(path.join(__dirname, 'assets', 'app-church.ico'))
  ? path.join(__dirname, 'assets', 'app-church.ico')
  : path.join(__dirname, '..', 'assets', 'app-church.ico');

const RECORDINGS_DIR = path.join(app.getPath('downloads'), 'AppChurch');
fs.mkdirSync(RECORDINGS_DIR, { recursive: true });

let mainWin = null;
const outputWins = new Map();
const rtmpProcs = new Map();

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1460,
    height: 870,
    minWidth: 1100,
    minHeight: 680,
    frame: false,
    backgroundColor: '#09090b',
    icon: fs.existsSync(ICON_FILE) ? ICON_FILE : undefined,
    title: 'App Church — Grace & Mercy Haitian Baptist Church of Tampa',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  loadAppHtml(mainWin);
  mainWin.on('closed', () => {
    stopAllStreams();
    for (const w of outputWins.values()) { if (!w.isDestroyed()) w.close(); }
    outputWins.clear();
    mainWin = null;
  });
}

function openOutputOnDisplay(role) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const externals = displays.filter(d => d.id !== primary.id);
  let target = primary;
  if (role === 'front-left' && externals[0]) target = externals[0];
  else if (role === 'front-right' && (externals[1] || externals[0])) target = externals[1] || externals[0];
  else if (role === 'confidence' && externals.length > 0) target = externals[externals.length - 1];

  const existing = outputWins.get(role);
  if (existing && !existing.isDestroyed()) { existing.focus(); return { ok: true, reused: true }; }

  const win = new BrowserWindow({
    x: target.bounds.x,
    y: target.bounds.y,
    width: target.bounds.width,
    height: target.bounds.height,
    frame: false,
    fullscreen: target.id !== primary.id,
    icon: fs.existsSync(ICON_FILE) ? ICON_FILE : undefined,
    backgroundColor: '#000000',
    title: `App Church — ${role}`,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  loadAppHtml(win, `view=${encodeURIComponent(role)}`);
  win.on('closed', () => outputWins.delete(role));
  outputWins.set(role, win);
  return { ok: true, displayCount: displays.length };
}

function stopAllStreams() {
  for (const [, proc] of rtmpProcs.entries()) {
    try { proc.stdin.end(); } catch (e) {}
    try { proc.kill('SIGTERM'); } catch (e) {}
  }
  rtmpProcs.clear();
}

// IPC: Custom frameless window controls
ipcMain.handle('gm:window-control', (_ev, action) => {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (action === 'minimize') mainWin.minimize();
  else if (action === 'maximize') mainWin.isMaximized() ? mainWin.unmaximize() : mainWin.maximize();
  else if (action === 'close') mainWin.close();
});

// IPC: External browser, displays, recordings folder
ipcMain.handle('gm:open-external', (_ev, url) => shell.openExternal(String(url || '')));
ipcMain.handle('gm:open-output', (_ev, role) => openOutputOnDisplay(role));
ipcMain.handle('gm:get-recordings-dir', () => RECORDINGS_DIR);
ipcMain.handle('gm:list-displays', () => screen.getAllDisplays().map(d => ({
  id: d.id, bounds: d.bounds, primary: d.id === screen.getPrimaryDisplay().id
})));

// IPC: OAuth 2.0 loopback login & DPAPI encrypted status
// Connect routes through oauth.startConnect: configured platforms open the
// provider's OAuth page in the default browser; unconfigured platforms open
// the platform's developer console in the browser (never an in-app dead end).
ipcMain.handle('gm:oauth-connect', (_ev, pid) => oauth.startConnect(pid));
ipcMain.handle('gm:oauth-save-client-id', (_ev, pid, clientId) => oauth.saveClientId(pid, clientId));
ipcMain.handle('gm:oauth-disconnect', (_ev, pid) => oauth.disconnect(pid));
ipcMain.handle('gm:oauth-status', () => oauth.getStatus());

// IPC: Simultaneous multistream via parallel FFmpeg relay processes
ipcMain.handle('gm:start-multistream', (_ev, cfg) => {
  stopAllStreams();
  const targets = Array.isArray(cfg && cfg.targets) ? cfg.targets : [];
  const started = [];
  for (const t of targets) {
    const url = (cfg.rtmpUrls && cfg.rtmpUrls[t]) || (cfg.backupRtmp || '');
    if (!url.startsWith('rtmp')) continue;
    const proc = spawn('ffmpeg', [
      '-f', 'gdigrab', '-framerate', '30', '-i', 'title=App Church — Clean Program Feed',
      '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '3500k', '-pix_fmt', 'yuv420p', '-g', '60',
      '-f', 'flv', url
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    proc.on('close', () => rtmpProcs.delete(t));
    rtmpProcs.set(t, proc);
    started.push(t);
  }
  return { ok: true, started };
});
ipcMain.handle('gm:stop-multistream', () => { stopAllStreams(); return { ok: true }; });

// --- In-app auto-updater (electron-updater -> GitHub Releases) --------------
// Framework: electron-updater's autoUpdater with the GitHub provider pointing
// at dodavagame-bot/app-church (see "publish" in desktop/package.json). The
// NSIS build emits latest.yml next to the installer on the GitHub release;
// the installed app reads it, compares versions (semver) against
// app.getVersion(), downloads the new installer in the background, verifies
// it against the SHA-512 checksum recorded in latest.yml, and installs it
// via quitAndInstall (guided NSIS install, app relaunches afterwards).
// The UI drives everything: autoDownload and autoInstallOnAppQuit stay OFF.
let autoUpdater = null;
try {
  autoUpdater = require('electron-updater').autoUpdater;
} catch (e) {
  autoUpdater = null; // electron-updater not installed (dev checkout) — the UI gets the fallback message
}

const UPDATER_MESSAGES = {
  offline: 'Update check failed — you appear to be offline. Connect this PC to the internet, then tap Retry.',
  rateLimited: 'GitHub is rate-limiting update checks right now (too many requests). Please wait a few minutes, then tap Retry.',
  noRelease: 'No published release was found on GitHub yet, so there is nothing to update to. Please try again later.',
  notInstalled: 'Automatic updates are available in the installed app. This copy is running unpacked (portable/dev), so please install App Church with App-Church-Setup-v2.0.2.exe to enable one-click updates.'
};

// Map raw electron-updater/network errors to clear, distinct human messages.
function updaterErrorInfo(err) {
  const raw = String((err && err.message) || err || '').trim();
  if (/app-update\.yml|dev-app-update\.yml/i.test(raw)) {
    return { kind: 'not-installed', message: UPDATER_MESSAGES.notInstalled };
  }
  if (/\b(403|429)\b/.test(raw) || /rate limit/i.test(raw)) {
    return { kind: 'rate-limited', message: UPDATER_MESSAGES.rateLimited };
  }
  if (/\b404\b/.test(raw) || /cannot find latest|no published versions|unable to find.*release/i.test(raw)) {
    return { kind: 'no-release', message: UPDATER_MESSAGES.noRelease };
  }
  if (/ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH|ERR_INTERNET|ERR_NAME|ERR_NETWORK|getaddrinfo|network error|socket hang up/i.test(raw)) {
    return { kind: 'offline', message: UPDATER_MESSAGES.offline };
  }
  return { kind: 'error', message: 'Update check failed: ' + (raw || 'unknown error') + ' Tap Retry to try again.' };
}

let updateState = { state: 'idle', version: app.getVersion() };
function sendUpdateStatus(patch) {
  updateState = Object.assign({}, updateState, patch, { version: app.getVersion() });
  if (mainWin && !mainWin.isDestroyed()) {
    try { mainWin.webContents.send('gm:update-status', updateState); } catch (e) {}
  }
  return updateState;
}

function updaterUnsupported() {
  return sendUpdateStatus({ state: 'unsupported', kind: 'not-installed', message: UPDATER_MESSAGES.notInstalled });
}

function setupAutoUpdater() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'checking', message: 'Checking for updates…' });
  });
  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      state: 'available',
      newVersion: (info && info.version) || '',
      releaseNotes: (info && typeof info.releaseNotes === 'string') ? info.releaseNotes : '',
      message: 'Update available: App Church v' + ((info && info.version) || '')
    });
  });
  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus({ state: 'up-to-date', message: "You're on the latest version (v" + app.getVersion() + ').' });
  });
  autoUpdater.on('download-progress', (p) => {
    const pct = Math.round((p && p.percent) || 0);
    sendUpdateStatus({
      state: 'downloading',
      percent: pct,
      transferred: (p && p.transferred) || 0,
      total: (p && p.total) || 0,
      message: 'Downloading update… ' + pct + '%'
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      state: 'downloaded',
      newVersion: (info && info.version) || '',
      message: 'Update v' + ((info && info.version) || '') + ' downloaded and verified — ready to install.'
    });
  });
  autoUpdater.on('error', (err) => {
    const info = updaterErrorInfo(err);
    sendUpdateStatus({ state: 'error', kind: info.kind, message: info.message });
  });
}

// IPC: Updater controls (invoked from the status-bar / settings update UI)
ipcMain.handle('gm:get-version', () => app.getVersion());
ipcMain.handle('gm:update-state', () => updateState);
ipcMain.handle('gm:update-check', async () => {
  if (!autoUpdater || !app.isPackaged) return updaterUnsupported();
  try {
    sendUpdateStatus({ state: 'checking', message: 'Checking for updates…' });
    await autoUpdater.checkForUpdates();
    return updateState;
  } catch (err) {
    const info = updaterErrorInfo(err);
    return sendUpdateStatus({ state: 'error', kind: info.kind, message: info.message });
  }
});
ipcMain.handle('gm:update-download', async () => {
  if (!autoUpdater || !app.isPackaged) return updaterUnsupported();
  try {
    sendUpdateStatus({ state: 'downloading', percent: 0, message: 'Downloading update… 0%' });
    await autoUpdater.downloadUpdate();
    return updateState;
  } catch (err) {
    const info = updaterErrorInfo(err);
    return sendUpdateStatus({ state: 'error', kind: info.kind, message: info.message });
  }
});
ipcMain.handle('gm:update-install', () => {
  if (!autoUpdater) return { ok: false, message: UPDATER_MESSAGES.notInstalled };
  stopAllStreams();
  // Guided install: closes App Church cleanly, runs the downloaded NSIS
  // installer (not silent), and relaunches the updated build afterwards.
  autoUpdater.quitAndInstall(false, true);
  return { ok: true };
});

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(['media', 'display-capture', 'fullscreen', 'window-management'].includes(permission));
  });
  setupAutoUpdater();
  createMainWindow();
});

app.on('window-all-closed', () => {
  stopAllStreams();
  if (process.platform !== 'darwin') app.quit();
});

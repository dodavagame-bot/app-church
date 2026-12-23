'use strict';
const { app, BrowserWindow, ipcMain, screen, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const oauth = require('./oauth-manager');

// Bind official Windows 11 taskbar identity
app.setAppUserModelId('org.graceandmercy.tampa.appchurch');

const HTML_FILE = fs.existsSync(path.join(__dirname, 'app church.html'))
  ? path.join(__dirname, 'app church.html')
  : path.join(__dirname, '..', 'app church.html');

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
  mainWin.loadFile(HTML_FILE);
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
  win.loadFile(HTML_FILE, { search: `view=${encodeURIComponent(role)}` });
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
ipcMain.handle('gm:oauth-connect', (_ev, pid) => oauth.startOAuthFlow(pid));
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

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(['media', 'display-capture', 'fullscreen', 'window-management'].includes(permission));
  });
  createMainWindow();
});

app.on('window-all-closed', () => {
  stopAllStreams();
  if (process.platform !== 'darwin') app.quit();
});

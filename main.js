'use strict';
// WallCaster — Electron main process.
// Owns the two windows (control UI + full-screen projector output), relays the
// mapping state from the control window to the output window, and runs ADB.

const { app, BrowserWindow, ipcMain, screen, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const adb = require('./lib/adb');

let controlWin = null;
let outputWin = null;
let lastState = null;

// webSecurity is off so local image/video files can be used as WebGL textures.
// The app only ever loads its own local pages — never remote content.
const webPreferences = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: false,
  backgroundThrottling: false,
};

function sendControl(channel, data) {
  if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send(channel, data);
}

function displayList() {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    index: i + 1,
    label: d.label || `Display ${i + 1}`,
    primary: d.id === primaryId,
    bounds: d.bounds,
    pixels: {
      width: Math.round(d.size.width * d.scaleFactor),
      height: Math.round(d.size.height * d.scaleFactor),
    },
    scaleFactor: d.scaleFactor,
  }));
}

function outputStatus() {
  if (!outputWin || outputWin.isDestroyed()) return { open: false };
  return { open: true, displayId: outputWin.__displayId, external: outputWin.__external };
}

function openOutput(displayId) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const d = displays.find((x) => x.id === displayId)
    || displays.find((x) => x.id !== primary.id)
    || primary;
  const external = d.id !== primary.id;

  if (outputWin && !outputWin.isDestroyed()) outputWin.destroy();

  const b = d.bounds;
  const geometry = external
    ? { x: b.x, y: b.y, width: b.width, height: b.height, frame: false }
    : { x: b.x + 80, y: b.y + 80, width: 960, height: 540, frame: true };

  const win = new BrowserWindow({
    ...geometry,
    show: false,
    backgroundColor: '#000000',
    title: 'WallCaster — Output',
    autoHideMenuBar: true,
    webPreferences,
  });
  win.__displayId = d.id;
  win.__external = external;
  outputWin = win;

  win.loadFile(path.join(__dirname, 'src', 'output.html'));
  win.once('ready-to-show', () => {
    if (external) {
      win.showInactive();
      win.setFullScreen(true);
      if (controlWin && !controlWin.isDestroyed()) controlWin.focus();
    } else {
      win.show();
    }
  });
  win.on('closed', () => {
    if (outputWin === win) {
      outputWin = null;
      sendControl('output:status', { open: false });
    }
  });

  const status = { open: true, displayId: d.id, external };
  sendControl('output:status', status);
  return status;
}

function createControl() {
  controlWin = new BrowserWindow({
    width: 1560,
    height: 940,
    minWidth: 1150,
    minHeight: 700,
    backgroundColor: '#111318',
    title: 'WallCaster',
    autoHideMenuBar: true,
    webPreferences,
  });
  controlWin.loadFile(path.join(__dirname, 'src', 'control.html'));
  controlWin.on('closed', () => {
    controlWin = null;
    if (outputWin && !outputWin.isDestroyed()) outputWin.close();
  });
}

// ---- IPC: state relay ------------------------------------------------------
ipcMain.on('state:push', (_e, s) => {
  lastState = s;
  if (outputWin && !outputWin.isDestroyed()) outputWin.webContents.send('state', s);
});
ipcMain.on('output:ready', (e) => {
  if (lastState) e.sender.send('state', lastState);
});

// ---- IPC: displays / output window ----------------------------------------
ipcMain.handle('displays:list', () => displayList());
ipcMain.handle('output:open', (_e, id) => openOutput(id));
ipcMain.handle('output:close', () => {
  if (outputWin && !outputWin.isDestroyed()) outputWin.close();
  return { open: false };
});
ipcMain.handle('output:status', () => outputStatus());

// ---- IPC: files ------------------------------------------------------------
ipcMain.handle('project:save', async (_e, data, filePath) => {
  let p = filePath;
  if (!p) {
    const r = await dialog.showSaveDialog(controlWin, {
      title: 'Save mapping project',
      defaultPath: 'my-mapping.json',
      filters: [{ name: 'WallCaster project', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  fs.writeFileSync(p, data, 'utf8');
  return p;
});

ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(controlWin, {
    title: 'Open mapping project',
    properties: ['openFile'],
    filters: [{ name: 'WallCaster project', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  return { path: p, data: fs.readFileSync(p, 'utf8') };
});

ipcMain.handle('media:pick', async (_e, kind) => {
  const filters = kind === 'video'
    ? [{ name: 'Video', extensions: ['mp4', 'webm', 'm4v', 'mov', 'ogv'] }]
    : [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] }];
  const r = await dialog.showOpenDialog(controlWin, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  return { path: p, url: pathToFileURL(p).href, name: path.basename(p) };
});

// Photo folders for slideshows (includes subfolders, e.g. an unzipped Google Photos album).
const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif']);
const MAX_PHOTOS = 2000;
function scanPhotos(folder) {
  const files = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const e of entries) {
      if (files.length >= MAX_PHOTOS) return;
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); } else if (PHOTO_EXT.has(path.extname(e.name).toLowerCase())) files.push(pathToFileURL(p).href);
    }
  };
  walk(folder, 0);
  return { folder, name: path.basename(folder), files };
}
ipcMain.handle('media:pickFolder', async () => {
  const r = await dialog.showOpenDialog(controlWin, { title: 'Choose a folder of photos', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  return scanPhotos(r.filePaths[0]);
});
ipcMain.handle('media:scanFolder', (_e, folder) => {
  if (typeof folder !== 'string' || !fs.existsSync(folder)) return null;
  return scanPhotos(folder);
});

// ---- IPC: ADB --------------------------------------------------------------
const ADB_METHODS = new Set([
  'status', 'connect', 'disconnect', 'key', 'text', 'shell', 'info',
  'packages', 'launch', 'screencap', 'scan', 'download', 'usbTcpip',
]);
ipcMain.handle('adb', (_e, method, ...args) => {
  if (!ADB_METHODS.has(method)) throw new Error(`Unknown ADB method: ${method}`);
  return adb[method](...args);
});

// ---- App lifecycle ---------------------------------------------------------
// The app used to be called "Capsule Mapper". On the first WallCaster launch, copy that
// profile (autosaved layout, settings, downloaded ADB tools) so nothing is lost.
function migrateOldProfile() {
  try {
    const dir = app.getPath('userData');
    if (path.basename(dir) !== 'WallCaster' || fs.existsSync(path.join(dir, 'Local Storage'))) return;
    const old = path.join(app.getPath('appData'), 'Capsule Mapper');
    if (!fs.existsSync(path.join(old, 'Local Storage'))) return;
    const skip = new Set(['LOCK', 'lockfile', 'SingletonLock', 'SingletonCookie', 'SingletonSocket', 'Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Crashpad']);
    fs.cpSync(old, dir, { recursive: true, force: false, filter: (src) => !skip.has(path.basename(src)) });
  } catch (e) { console.warn('Profile migration skipped:', e.message); }
}

app.whenReady().then(() => {
  migrateOldProfile();
  adb.setToolsDir(app.getPath('userData'));
  createControl();
  const notify = () => sendControl('displays:changed', displayList());
  screen.on('display-added', notify);
  screen.on('display-removed', notify);
  screen.on('display-metrics-changed', notify);
});

app.on('window-all-closed', () => app.quit());

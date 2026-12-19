'use strict';
// WallCaster — Electron main process.
// Owns the two windows (control UI + full-screen projector output), relays the
// mapping state from the control window to the output window, and runs ADB.

const { app, BrowserWindow, ipcMain, screen, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const adb = require('./lib/adb');

// The GPU video encoder can silently produce empty recordings (seen on Windows: the
// first recordings of a session were 0 bytes). The software VP8 encoder is reliable and
// fast enough for show videos. Video *playback* stays hardware-accelerated.
app.commandLine.appendSwitch('disable-accelerated-video-encode');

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

// ---- IPC: live info (weather, text files) ----------------------------------
// Weather comes from Open-Meteo (free, no account or key). Only the place name the
// user typed is sent. Results are cached so both windows share one request.
const geoCache = new Map();
const weatherCache = new Map();
const WEATHER_TTL = 15 * 60 * 1000;
async function getJson(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'WallCaster' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function geocode(place) {
  const m = place.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (m) return { lat: +m[1], lon: +m[2], name: `${(+m[1]).toFixed(2)}, ${(+m[2]).toFixed(2)}` };
  const key = place.toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key);
  // "Springfield, IL" → search the first part, prefer a result matching the rest
  const [name, ...rest] = place.split(',').map((s) => s.trim()).filter(Boolean);
  const j = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=${encodeURIComponent(name)}`);
  const list = (j && j.results) || [];
  if (!list.length) throw new Error(`Couldn't find "${place}"`);
  const want = rest.join(' ').toLowerCase();
  const hit = (want && list.find((r) => [r.admin1, r.country, r.country_code].some((v) => v && (v.toLowerCase() === want || v.toLowerCase().startsWith(want))))) || list[0];
  const g = { lat: hit.latitude, lon: hit.longitude, name: hit.name };
  geoCache.set(key, g);
  return g;
}
const inflight = new Map();
ipcMain.handle('live:weather', async (_e, place, units) => {
  place = String(place || '').trim().slice(0, 100);
  if (!place) return { error: 'Enter a city in the Inspector' };
  const f = units === 'c';
  const key = `${place.toLowerCase()}|${f ? 'c' : 'f'}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < WEATHER_TTL) return hit.data;
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    try {
      const g = await geocode(place);
      const q = new URLSearchParams({
        latitude: g.lat, longitude: g.lon, timezone: 'auto', forecast_days: '5',
        current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        temperature_unit: f ? 'celsius' : 'fahrenheit', wind_speed_unit: f ? 'kmh' : 'mph',
      });
      const j = await getJson(`https://api.open-meteo.com/v1/forecast?${q}`);
      const c = j.current || {}, d = j.daily || {};
      const data = {
        place: g.name, units: f ? 'C' : 'F', wind: f ? 'km/h' : 'mph',
        current: { temp: c.temperature_2m, feels: c.apparent_temperature, code: c.weather_code, windSpeed: c.wind_speed_10m, humidity: c.relative_humidity_2m, isDay: !!c.is_day },
        daily: (d.time || []).map((t, i) => ({ date: t, code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null })),
        at: Date.now(),
      };
      weatherCache.set(key, { at: Date.now(), data });
      return data;
    } catch (e) {
      const data = { error: e.name === 'AbortError' ? 'Weather service timed out' : e.message };
      if (hit) return { ...hit.data, stale: true }; // keep showing the last good forecast
      weatherCache.set(key, { at: Date.now() - WEATHER_TTL + 60000, data }); // retry in a minute
      return data;
    } finally { inflight.delete(key); }
  })();
  inflight.set(key, p);
  return p;
});

const TEXT_EXT = new Set(['.txt', '.md', '.csv', '.log']);
ipcMain.handle('live:pickText', async () => {
  const r = await dialog.showOpenDialog(controlWin, { title: 'Choose a text file', properties: ['openFile'], filters: [{ name: 'Text', extensions: ['txt', 'md', 'csv', 'log'] }] });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});
ipcMain.handle('live:readText', (_e, file) => {
  if (typeof file !== 'string' || !TEXT_EXT.has(path.extname(file).toLowerCase())) return { error: 'Choose a .txt file' };
  try {
    const st = fs.statSync(file);
    if (st.size > 256 * 1024) return { error: 'File is too large (max 256 KB)' };
    return { text: fs.readFileSync(file, 'utf8'), mtime: st.mtimeMs, name: path.basename(file) };
  } catch { return { error: `Can't read ${path.basename(file)}` }; }
});

// ---- IPC: standalone show (record → save / send to the projector) ----------
const videosDir = () => path.join(app.getPath('userData'), 'videos');
ipcMain.handle('standalone:save', (_e, bytes, ext) => {
  if (!['mp4', 'webm'].includes(ext)) throw new Error('Unsupported video type');
  fs.mkdirSync(videosDir(), { recursive: true });
  const file = path.join(videosDir(), `wallcaster-show.${ext}`);
  fs.writeFileSync(file, Buffer.from(bytes));
  return { path: file, size: fs.statSync(file).size };
});
const insideVideos = (p) => typeof p === 'string' && path.resolve(p).startsWith(path.resolve(videosDir()) + path.sep);
ipcMain.handle('standalone:export', async (_e, src) => {
  if (!insideVideos(src)) throw new Error('No recording to save');
  const ext = path.extname(src).slice(1);
  const r = await dialog.showSaveDialog(controlWin, { title: 'Save show video', defaultPath: `WallCaster show.${ext}`, filters: [{ name: 'Video', extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  fs.copyFileSync(src, r.filePath);
  return r.filePath;
});
ipcMain.handle('standalone:push', (_e, src) => {
  if (!insideVideos(src)) throw new Error('No recording to send');
  return adb.pushFile(src, '/sdcard/Movies/WallCaster', path.basename(src));
});
ipcMain.handle('standalone:play', (_e, remote) => adb.playVideo(remote));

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

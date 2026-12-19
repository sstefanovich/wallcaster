'use strict';
// Thin wrapper around the adb command-line tool for controlling an
// Android-based projector (e.g. Anker Nebula) over Wi-Fi (adb connect <ip>:5555).

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const net = require('net');
const os = require('os');

const EXE = process.platform === 'win32' ? 'adb.exe' : 'adb';
let toolsDir = null;
let adbPath = null;
let serial = null;

function setToolsDir(dir) { toolsDir = dir; }

function findAdb() {
  const c = [];
  if (toolsDir) c.push(path.join(toolsDir, 'platform-tools', EXE));
  c.push(path.join(__dirname, '..', 'platform-tools', EXE));
  const sdks = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
  ];
  for (const s of sdks) if (s) c.push(path.join(s, 'platform-tools', EXE));
  for (const dir of (process.env.PATH || '').split(path.delimiter)) if (dir) c.push(path.join(dir, EXE));
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}

function run(args, { timeout = 10000, buffer = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!adbPath) adbPath = findAdb();
    if (!adbPath) return reject(new Error('ADB not found. Click "Download ADB" in the Projector panel.'));
    execFile(adbPath, args, {
      timeout,
      windowsHide: true,
      encoding: buffer ? 'buffer' : 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr && stderr.toString().trim()) || (err.killed ? 'ADB command timed out' : err.message);
        return reject(new Error(msg));
      }
      resolve(stdout);
    });
  });
}

function needSerial() {
  if (!serial) throw new Error('Not connected to the projector.');
  return serial;
}

function shellRaw(cmd, opts) {
  return run(['-s', needSerial(), 'shell', cmd], opts);
}

async function deviceState(s) {
  const out = await run(['devices']);
  for (const line of out.split(/\r?\n/).slice(1)) {
    const [id, st] = line.trim().split(/\s+/);
    if (id === s) return st;
  }
  return 'disconnected';
}

let usbOptOut = false;

// A device attached by USB cable (serial without ":port") that's ready to use.
async function findUsbDevice() {
  const out = await run(['devices']);
  for (const line of out.split(/\r?\n/).slice(1)) {
    const [id, st] = line.trim().split(/\s+/);
    if (id && st === 'device' && !id.includes(':') && !id.startsWith('emulator-')) return id;
  }
  return null;
}

async function status() {
  if (!adbPath) adbPath = findAdb();
  let state = 'disconnected';
  if (adbPath && !serial && !usbOptOut) {
    try { serial = await findUsbDevice(); } catch { /* ignore */ }
  }
  if (adbPath && serial) {
    try { state = await deviceState(serial); } catch { state = 'error'; }
    // USB cable pulled: forget it so a later Wi-Fi connect or replug is picked up
    if (state === 'disconnected' && !serial.includes(':')) serial = null;
  }
  return { adbPath, serial, state, transport: serial ? (serial.includes(':') ? 'wifi' : 'usb') : null };
}

async function connect(host) {
  host = String(host || '').trim();
  if (!/^[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(host)) {
    throw new Error('Enter the projector IP address, e.g. 192.168.1.50');
  }
  const target = host.includes(':') ? host : `${host}:5555`;
  const out = (await run(['connect', target], { timeout: 15000 })).trim();
  if (!/connected to/i.test(out) || /failed|cannot|unable/i.test(out)) {
    throw new Error(out || 'Connection failed');
  }
  serial = target;
  usbOptOut = false;
  const state = await deviceState(target);
  return { serial, state, message: out };
}

async function disconnect() {
  if (serial && serial.includes(':')) { try { await run(['disconnect', serial]); } catch { /* ignore */ } }
  if (serial && !serial.includes(':')) usbOptOut = true; // stop auto-using the USB device
  serial = null;
  return { serial: null, state: 'disconnected' };
}

// Remote-control key press. Accepts Android key names (KEYCODE_HOME) or numbers.
async function key(code) {
  const c = String(code);
  if (!/^[A-Z0-9_]+$/.test(c)) throw new Error('Invalid key code');
  await shellRaw(`input keyevent ${c}`);
  return true;
}

async function text(t) {
  const s = String(t || '');
  if (!/^[\w .,@\-]*$/.test(s)) throw new Error('Text may only contain letters, digits, spaces and . , @ - _');
  await shellRaw(`input text "${s.replace(/ /g, '%s')}"`);
  return true;
}

async function shell(cmd) {
  return shellRaw(String(cmd || ''), { timeout: 20000 });
}

async function info() {
  const sh = (c) => shellRaw(c).catch(() => '');
  const [props, battery, size, power] = await Promise.all([
    sh('getprop'),
    sh('dumpsys battery'),
    sh('wm size'),
    sh('dumpsys power | grep -m1 mWakefulness='),
  ]);
  const p = {};
  for (const m of props.matchAll(/^\[([^\]]+)\]: \[([^\]]*)\]/gm)) p[m[1]] = m[2];
  const bv = (k) => {
    const m = battery.match(new RegExp(`^\\s*${k}:\\s*(.+)$`, 'mi'));
    return m ? m[1].trim() : null;
  };
  const level = bv('level');
  return {
    model: p['ro.product.model'] || '',
    manufacturer: p['ro.product.manufacturer'] || '',
    device: p['ro.product.device'] || '',
    android: p['ro.build.version.release'] || '',
    sdk: p['ro.build.version.sdk'] || '',
    build: p['ro.build.display.id'] || '',
    battery: level != null ? {
      level: Number(level),
      ac: bv('AC powered') === 'true',
      usb: bv('USB powered') === 'true',
      charging: Number(bv('status')) === 2,
    } : null,
    screen: (size.match(/(\d+x\d+)/) || [])[1] || '',
    wake: (power.match(/mWakefulness=(\w+)/) || [])[1] || '',
  };
}

async function packages() {
  const out = await shellRaw('pm list packages', { timeout: 20000 });
  return out.split(/\r?\n/).map((l) => l.replace(/^package:/, '').trim()).filter(Boolean).sort();
}

async function launch(pkg) {
  const p = String(pkg || '');
  if (!/^[A-Za-z0-9_.]+$/.test(p)) throw new Error('Invalid package name');
  let out = await shellRaw(`monkey -p ${p} -c android.intent.category.LEANBACK_LAUNCHER 1`).catch((e) => e.message);
  if (/No activities found|aborted/i.test(out)) {
    out = await shellRaw(`monkey -p ${p} -c android.intent.category.LAUNCHER 1`).catch((e) => e.message);
  }
  if (/No activities found|aborted/i.test(out)) throw new Error(`${p} has no launchable screen`);
  return true;
}

async function screencap() {
  const buf = await run(['-s', needSerial(), 'exec-out', 'screencap', '-p'], { timeout: 20000, buffer: true });
  if (!buf || !buf.length) throw new Error('Projector returned an empty screenshot');
  return `data:image/png;base64,${buf.toString('base64')}`;
}

// Copy a file to the projector's storage and tell the media scanner about it.
async function pushFile(local, remoteDir, name) {
  if (!/^\/sdcard\/[\w/.-]+$/.test(remoteDir) || !/^[\w.-]+$/.test(name)) throw new Error('Invalid destination');
  const s = needSerial();
  await shellRaw(`mkdir -p ${remoteDir}`);
  const remote = `${remoteDir}/${name}`;
  await run(['-s', s, 'push', local, remote], { timeout: 30 * 60 * 1000 });
  await shellRaw(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://${remote}`).catch(() => {});
  return remote;
}

// Open a video on the projector in its default video player.
async function playVideo(remote) {
  if (!/^\/sdcard\/[\w/.-]+\.(mp4|webm)$/.test(String(remote))) throw new Error('Invalid video path');
  const mime = remote.endsWith('.webm') ? 'video/webm' : 'video/mp4';
  await shellRaw('input keyevent KEYCODE_WAKEUP').catch(() => {});
  const out = await shellRaw(`am start -a android.intent.action.VIEW -d file://${remote} -t ${mime}`);
  if (/Error|Exception/i.test(out)) throw new Error(out.trim().split(/\r?\n/).pop());
  return true;
}

// One-off helper: with the projector on a USB *data* cable, switch adbd to TCP 5555.
async function usbTcpip() {
  const out = await run(['-d', 'tcpip', '5555'], { timeout: 15000 });
  return out.trim() || 'restarting in TCP mode port: 5555';
}

function probe(host, port, timeout) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host, port });
    const done = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(timeout, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

// Look for devices with the ADB port open on the local /24 networks.
async function scan(port = 5555) {
  const bases = new Set();
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      bases.add(a.address.split('.').slice(0, 3).join('.'));
    }
  }
  const targets = [];
  for (const b of bases) for (let i = 1; i < 255; i++) targets.push(`${b}.${i}`);
  const found = [];
  let idx = 0;
  const worker = async () => {
    while (idx < targets.length) {
      const ip = targets[idx++];
      if (await probe(ip, port, 600)) found.push(ip);
    }
  };
  await Promise.all(Array.from({ length: 96 }, worker));
  return found.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

// Download Google's official Android platform-tools into the app's data folder.
async function download() {
  if (!toolsDir) throw new Error('Tools folder not set');
  const plat = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'darwin' : 'linux';
  const url = `https://dl.google.com/android/repository/platform-tools-latest-${plat}.zip`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(toolsDir, { recursive: true });
  const zip = path.join(toolsDir, 'platform-tools.zip');
  fs.writeFileSync(zip, buf);
  const tar = process.platform === 'win32'
    ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'unzip';
  const args = process.platform === 'win32' ? ['-xf', zip, '-C', toolsDir] : ['-o', zip, '-d', toolsDir];
  await new Promise((ok, fail) => execFile(tar, args, { windowsHide: true }, (e) => (e ? fail(e) : ok())));
  fs.unlinkSync(zip);
  adbPath = null;
  const p = findAdb();
  if (!p) throw new Error('Downloaded platform-tools but adb was not found');
  return p;
}

module.exports = {
  setToolsDir, status, connect, disconnect, key, text, shell, info,
  packages, launch, screencap, scan, download, usbTcpip, pushFile, playVideo,
};

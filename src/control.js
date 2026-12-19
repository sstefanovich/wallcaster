'use strict';
// WallCaster — control window: mapping editor, layers, output and projector (ADB) control.

// `api` is the global exposed by preload.js (window.api).
const { CONTENT, CONTENT_LIST, CORNER_COLORS, Renderer } = window.Mapper;

const PALETTE = ['#4cc3ff', '#ff9f43', '#3ddc84', '#ff5c8a', '#b18cff', '#ffd24d', '#4dd8c8', '#ff6b4d'];
const RES_PRESETS = [
  { w: 1280, h: 720, label: '720p · 1280×720' },
  { w: 1920, h: 1080, label: '1080p · 1920×1080' },
  { w: 854, h: 480, label: '480p · 854×480' },
  { w: 1024, h: 768, label: 'XGA · 1024×768' },
  { w: 1280, h: 800, label: 'WXGA · 1280×800' },
  { w: 3840, h: 2160, label: '4K · 3840×2160' },
];
const AUTOSAVE_KEY = 'wallcaster.autosave';
// carry settings over from when the app was called Capsule Mapper
for (const k of ['autosave', 'adb', 'ip']) {
  const old = localStorage.getItem(`capsuleMapper.${k}`);
  if (old != null && localStorage.getItem(`wallcaster.${k}`) == null) localStorage.setItem(`wallcaster.${k}`, old);
}

const $ = (s) => document.querySelector(s);
const r2 = (v) => Math.round(v * 100) / 100;
const clone = (o) => JSON.parse(JSON.stringify(o));

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden'].includes(k)) e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// ============================================================ state
let state = defaultState();
let sel = { id: null, point: null };
let projectPath = null;
let dirty = false;
let outputOpen = false;
let displays = [];
const undoStack = [];
const redoStack = [];

function uid() { return Math.random().toString(36).slice(2, 10); }
function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((p) => p.map(r2)); }

function defaultState() {
  return { version: 1, output: { width: 1280, height: 720 }, layers: [], showGuides: true, blackout: false, globalPattern: null,
    linkCorners: localStorage.getItem('wallcaster.links') !== 'off' }; // linkCorners: not saved, read by the renderer
}

function nextNumber(prefix) {
  let n = 0;
  for (const L of state.layers) {
    const m = L.name.match(new RegExp(`^${prefix} (\\d+)$`));
    if (m) n = Math.max(n, +m[1]);
  }
  return n + 1;
}

function makeSurface() {
  const { width: W, height: H } = state.output;
  const n = nextNumber('Surface');
  const off = ((n - 1) % 5) * 0.04;
  return {
    id: uid(), kind: 'quad', name: `Surface ${n}`,
    corners: rect(W * (0.3 + off), H * (0.3 + off), W * 0.4, H * 0.4),
    content: { type: 'pattern', id: 'grid' },
    color: PALETTE[(n - 1) % PALETTE.length],
    opacity: 1, brightness: 1, feather: 0, visible: true, locked: false,
  };
}

function makeMask() {
  const { width: W, height: H } = state.output;
  const n = nextNumber('Mask');
  return {
    id: uid(), kind: 'mask', name: `Mask ${n}`,
    points: rect(W * 0.42, H * 0.4, W * 0.16, H * 0.2),
    feather: 0, invert: false, visible: true, locked: false,
  };
}

function normalizeLayer(L) {
  if (!L || (L.kind !== 'quad' && L.kind !== 'mask')) return null;
  const pts = L.kind === 'quad' ? L.corners : L.points;
  if (!Array.isArray(pts) || pts.length < (L.kind === 'quad' ? 4 : 3)) return null;
  const base = { id: L.id || uid(), name: L.name || (L.kind === 'quad' ? 'Surface' : 'Mask'), visible: L.visible !== false, locked: !!L.locked };
  if (L.kind === 'quad') {
    return {
      ...base, kind: 'quad', corners: pts.slice(0, 4).map((p) => [+p[0] || 0, +p[1] || 0]),
      content: L.content && L.content.type ? L.content : { type: 'pattern', id: 'grid' },
      color: L.color || PALETTE[0], opacity: L.opacity ?? 1, brightness: L.brightness ?? 1, feather: L.feather ?? 0,
      group: L.group || null,
      crop: L.crop && typeof L.crop === 'object'
        ? { zoom: +L.crop.zoom || 1, x: +L.crop.x || 0, y: +L.crop.y || 0, rot: +L.crop.rot || 0 } : null,
    };
  }
  return { ...base, kind: 'mask', points: pts.map((p) => [+p[0] || 0, +p[1] || 0]), feather: L.feather ?? 0, invert: !!L.invert };
}

function loadState(s) {
  const out = s && s.output && s.output.width > 0 && s.output.height > 0
    ? { width: +s.output.width, height: +s.output.height } : { width: 1280, height: 720 };
  state = {
    ...defaultState(),
    output: out,
    layers: Array.isArray(s && s.layers) ? s.layers.map(normalizeLayer).filter(Boolean) : [],
    showGuides: !s || s.showGuides !== false,
  };
  sel = { id: null, point: null };
  undoStack.length = 0;
  redoStack.length = 0;
}

function serialize() {
  return { app: 'wallcaster', version: 1, output: state.output, layers: state.layers, showGuides: state.showGuides };
}

const getLayer = (id) => state.layers.find((L) => L.id === id) || null;

// ---- content framing (zoom / move / rotate inside a surface)
let framingInputs = {};
function cropOf(L) {
  if (!L.crop) L.crop = { zoom: 1, x: 0, y: 0, rot: 0 };
  return L.crop;
}
// Update the inspector's framing sliders after Alt+drag / Alt+scroll, without rebuilding it.
function refreshFraming() {
  const L = getLayer(sel.id);
  if (!L || !L.crop) return;
  for (const [k, f] of Object.entries(framingInputs)) {
    if (!f.input || !f.input.isConnected) continue;
    f.input.value = L.crop[k];
    f.out.textContent = f.fmt(+L.crop[k]);
  }
}

// ---- joined surfaces (groups share one image spread across all members)
const GROUPS = ['A', 'B', 'C', 'D', 'E', 'F'];
const groupMembers = (g) => state.layers.filter((L) => L.kind === 'quad' && g && L.group === g);
function syncGroup(L) {
  if (!L.group) return;
  for (const o of groupMembers(L.group)) if (o !== L) o.content = clone(L.content);
}
const pointsOf = (L) => (L.kind === 'quad' ? L.corners : L.points);

// ============================================================ undo
let lastUndo = { tag: null, time: 0 };
function snapshot() { return JSON.stringify({ layers: state.layers, output: state.output }); }
function pushUndo(tag) {
  const now = Date.now();
  if (tag && tag === lastUndo.tag && now - lastUndo.time < 1000) { lastUndo.time = now; return; }
  undoStack.push(snapshot());
  if (undoStack.length > 200) undoStack.shift();
  redoStack.length = 0;
  lastUndo = { tag, time: now };
}
function restore(json) {
  const o = JSON.parse(json);
  state.layers = o.layers;
  state.output = o.output;
  if (!getLayer(sel.id)) sel = { id: null, point: null };
  lastUndo = { tag: null, time: 0 };
  changed({ structure: true });
  layoutStage();
  renderToolbar();
}
function undo() { if (!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); }

// ============================================================ change propagation
let pushPending = false;
function schedulePush() {
  if (pushPending) return;
  pushPending = true;
  requestAnimationFrame(() => {
    pushPending = false;
    api.pushState({ ...state, selection: sel });
  });
}

let autosaveTimer = null;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ state: serialize(), projectPath, dirty })); } catch { /* ignore */ }
  }, 400);
}

// opts: structure → rebuild layer list + inspector; layers → layer list only; coords → refresh coord inputs
function changed(opts = {}) {
  dirty = true;
  updateTitle();
  schedulePush();
  scheduleAutosave();
  if (opts.structure) { renderLayers(); renderInspector(); }
  else {
    if (opts.layers) renderLayers();
    if (opts.coords) refreshCoords();
  }
  updateBadges();
}

// For settings that aren't part of the saved project (blackout, test pattern).
function liveChanged() { schedulePush(); updateBadges(); renderToolbar(); }

function setSelection(id, point = null) {
  const switched = id !== sel.id;
  sel = { id, point };
  if (switched) { renderLayers(); renderInspector(); } else refreshCoords();
  schedulePush();
}

function updateTitle() {
  const name = projectPath ? projectPath.split(/[\\/]/).pop() : 'untitled';
  $('#projName').textContent = name + (dirty ? ' •' : '');
  document.title = `${name}${dirty ? ' •' : ''} — WallCaster`;
}

function toast(msg, kind = 'info') {
  const s = $('#statusMsg');
  s.textContent = msg;
  s.className = kind;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { s.textContent = 'Ready'; s.className = ''; }, kind === 'error' ? 9000 : 4500);
}

const cleanErr = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// ============================================================ stage / preview
const stage = $('#stage');
const frameEl = $('#frame');
const ovc = $('#overlay');
const renderer = new Renderer($('#gl'), ovc, 'editor');

// Editor view: zoom (mouse wheel) and pan (drag empty space / middle button). zoom 1 = fit.
// The overlay covers the whole stage, so corners outside the projection can still be grabbed.
const view = { zoom: 1, panX: 0, panY: 0 };
function fitSize() {
  const r = stage.getBoundingClientRect();
  const pad = 52;
  const aw = Math.max(50, r.width - pad * 2), ah = Math.max(50, r.height - pad * 2);
  const asp = state.output.width / state.output.height;
  let w = aw, h = aw / asp;
  if (h > ah) { h = ah; w = ah * asp; }
  return { r, w, h };
}
function layoutStage() {
  const { r, w, h } = fitSize();
  const W = Math.floor(w * view.zoom), H = Math.floor(h * view.zoom);
  const fl = Math.round((r.width - W) / 2 + view.panX), ft = Math.round((r.height - H) / 2 + view.panY);
  Object.assign(frameEl.style, { position: 'absolute', left: `${fl}px`, top: `${ft}px`, width: `${W}px`, height: `${H}px` });
  ovc.style.inset = 'auto'; // (shorthand: set first, or it would reset left/top)
  Object.assign(ovc.style, { left: `${-fl}px`, top: `${-ft}px`, width: `${Math.round(r.width)}px`, height: `${Math.round(r.height)}px` });
  renderer.overlayOffset = [fl, ft];
  const zl = $('#zoomLabel');
  if (zl) zl.textContent = `${Math.round(view.zoom * 100)}%`;
}
new ResizeObserver(layoutStage).observe(stage);
// Zoom keeping the point under (cx, cy) — client coordinates — fixed on screen.
function zoomView(factor, cx, cy) {
  const before = glEl.getBoundingClientRect();
  const nz = Math.max(0.2, Math.min(4, view.zoom * factor));
  if (nz === view.zoom) return;
  const { r, w, h } = fitSize();
  if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
  const fx = (cx - before.left) / before.width, fy = (cy - before.top) / before.height;
  const W = w * nz, H = h * nz;
  view.zoom = nz;
  view.panX = cx - r.left - fx * W - (r.width - W) / 2;
  view.panY = cy - r.top - fy * H - (r.height - H) / 2;
  layoutStage();
}
function fitView() { view.zoom = 1; view.panX = 0; view.panY = 0; layoutStage(); }
// Zoom out until every corner of every surface is on screen.
function showAll() {
  let x0 = 0, y0 = 0, x1 = state.output.width, y1 = state.output.height;
  for (const L of state.layers) for (const [x, y] of pointsOf(L)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const { r, w, h } = fitSize();
  const sx = w / state.output.width; // screen px per output px at zoom 1
  const z = Math.max(0.2, Math.min(1, Math.min((r.width - 80) / ((x1 - x0) * sx), (r.height - 80) / ((y1 - y0) * sx))));
  view.zoom = z;
  // centre the bounding box
  const cxOut = (x0 + x1) / 2, cyOut = (y0 + y1) / 2;
  const W = w * z, H = h * z;
  view.panX = -(cxOut / state.output.width - 0.5) * W;
  view.panY = -(cyOut / state.output.height - 0.5) * H;
  layoutStage();
}
$('#zoomIn').addEventListener('click', () => zoomView(1.25));
$('#zoomOut').addEventListener('click', () => zoomView(0.8));
$('#zoomFit').addEventListener('click', fitView);
$('#zoomAll').addEventListener('click', showAll);
stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const L = getLayer(sel.id);
  if (e.altKey && L && L.kind === 'quad' && !L.locked) { // Alt+wheel: zoom the content inside the selected surface
    pushUndo(`crop:${L.id}`);
    const c = cropOf(L);
    c.zoom = Math.round(Math.max(0.1, Math.min(10, c.zoom * Math.exp(-e.deltaY * 0.0015))) * 1000) / 1000;
    changed({});
    refreshFraming();
    return;
  }
  zoomView(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
}, { passive: false });

function loop(t) {
  renderer.state = state;
  renderer.sel = sel;
  renderer.frame(t);
  requestAnimationFrame(loop);
}

function updateBadges() {
  const b = $('#badges');
  b.replaceChildren();
  if (state.blackout) b.append(el('span', { class: 'badge red' }, 'PROJECTOR BLACKED OUT'));
  if (state.globalPattern) b.append(el('span', { class: 'badge blue' }, `FULL-FRAME TEST · ${(CONTENT[state.globalPattern] || {}).name || ''}`));
  if (!outputOpen) b.append(el('span', { class: 'badge' }, 'OUTPUT CLOSED'));
}

// ============================================================ geometry helpers
// Measured against the projection (#gl), not the overlay, which extends past it.
const glEl = $('#gl');
function toOut(e) {
  const r = glEl.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * state.output.width, (e.clientY - r.top) / r.height * state.output.height];
}
function pxToOut(px) { return px * state.output.width / glEl.getBoundingClientRect().width; }

function nearestPoint(pts, p, tol) {
  let best = -1, bd = tol;
  pts.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= bd) { bd = d; best = i; } });
  return best;
}
function pointInPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function nearestEdge(pts, p) {
  let best = { index: -1, dist: Infinity, point: null };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
    const q = [a[0] + t * dx, a[1] + t * dy];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < best.dist) best = { index: i, dist: d, point: q };
  }
  return best;
}

function hitTest(p) {
  const tol = pxToOut(10);
  const selL = getLayer(sel.id);
  if (selL && !selL.locked) {
    const i = nearestPoint(pointsOf(selL), p, tol);
    if (i >= 0) return { L: selL, point: i };
  }
  // masks render on top, so test them first; then top-most surfaces first
  const order = [...state.layers].reverse().sort((a, b) => (b.kind === 'mask') - (a.kind === 'mask'));
  for (const L of order) {
    if (!L.visible || L.locked) continue;
    const i = nearestPoint(pointsOf(L), p, tol);
    if (i >= 0) return { L, point: i };
  }
  for (const L of order) {
    if (L.visible && pointInPoly(p, pointsOf(L))) return { L, point: null };
  }
  return null;
}

// ============================================================ linked corners
// Corners of different surfaces/masks at the same spot move together (e.g. the shared
// edge of a box's front and top faces), and a dragged corner snaps onto a nearby one.
let linkCorners = localStorage.getItem('wallcaster.links') !== 'off';
$('#chkLinks').checked = linkCorners;
$('#chkLinks').addEventListener('change', (e) => {
  linkCorners = e.target.checked;
  state.linkCorners = linkCorners;
  localStorage.setItem('wallcaster.links', linkCorners ? 'on' : 'off');
  schedulePush();
});
const LINK_PX = 4;  // corners closer than this (screen px) count as touching
const SNAP_PX = 10; // a dragged corner snaps onto another within this distance
// Other layers' points touching point i of layer L (the actual point arrays, so they can be moved).
function linkedPoints(L, i) {
  const q0 = pointsOf(L)[i];
  if (!q0) return [];
  const tol = pxToOut(LINK_PX);
  const out = [];
  for (const o of state.layers) {
    if (o === L || !o.visible || o.locked) continue;
    for (const q of pointsOf(o)) if (Math.hypot(q[0] - q0[0], q[1] - q0[1]) <= tol) out.push(q);
  }
  return out;
}
// The nearest other layer's point to p within snapping distance, ignoring `skip` points.
function snapPoint(L, p, skip) {
  let best = null, bd = pxToOut(SNAP_PX);
  for (const o of state.layers) {
    if (o === L || !o.visible) continue;
    for (const q of pointsOf(o)) {
      if (skip.has(q)) continue;
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d <= bd) { bd = d; best = q; }
    }
  }
  return best;
}

// ============================================================ mouse editing
let drag = null;

ovc.addEventListener('mousedown', (e) => {
  if (e.button === 1) { e.preventDefault(); drag = { pan: true, x: e.clientX, y: e.clientY, px: view.panX, py: view.panY }; return; }
  if (e.button !== 0) return;
  ovc.focus();
  const p = toOut(e);
  const hit = hitTest(p);
  if (!hit) { setSelection(null); drag = { pan: true, x: e.clientX, y: e.clientY, px: view.panX, py: view.panY }; return; }
  setSelection(hit.L.id, hit.point);
  if (hit.L.locked) { toast(`${hit.L.name} is locked`, 'warn'); return; }
  if (e.altKey && hit.L.kind === 'quad') { // Alt+drag: slide the content inside the surface
    drag = { content: true, id: hit.L.id, last: p, moved: false };
    return;
  }
  drag = { id: hit.L.id, point: hit.point, last: p, moved: false };
  if (hit.point != null) {
    const pt = pointsOf(hit.L)[hit.point];
    drag.raw = [pt[0], pt[1]]; // unsnapped position, so a snapped corner can be pulled away again
    drag.link = linkCorners && !e.ctrlKey;
    drag.links = drag.link ? linkedPoints(hit.L, hit.point) : [];
  }
});

window.addEventListener('mousemove', (e) => {
  if (drag && drag.pan) {
    view.panX = drag.px + (e.clientX - drag.x); view.panY = drag.py + (e.clientY - drag.y);
    ovc.style.cursor = 'grabbing';
    layoutStage();
    return;
  }
  if (drag && drag.content) {
    const L = getLayer(drag.id);
    if (!L) { drag = null; return; }
    const p = toOut(e);
    const f = e.shiftKey ? 0.25 : 1;
    const xs = L.corners.map((q) => q[0]), ys = L.corners.map((q) => q[1]);
    const bw = Math.max(1, Math.max(...xs) - Math.min(...xs)), bh = Math.max(1, Math.max(...ys) - Math.min(...ys));
    if (!drag.moved) { pushUndo(); drag.moved = true; }
    const c = cropOf(L);
    c.x = Math.round((c.x + (p[0] - drag.last[0]) * f / bw) * 1000) / 1000;
    c.y = Math.round((c.y + (p[1] - drag.last[1]) * f / bh) * 1000) / 1000;
    drag.last = p;
    changed({});
    refreshFraming();
    return;
  }
  if (e.target === ovc || drag) {
    const p = toOut(e);
    $('#coords').textContent = `x ${Math.round(p[0])}  y ${Math.round(p[1])}`;
  }
  if (!drag) {
    if (e.target === ovc) {
      const hit = hitTest(toOut(e));
      ovc.style.cursor = !hit ? 'default' : hit.point != null ? 'crosshair' : hit.L.locked ? 'not-allowed' : 'move';
    }
    return;
  }
  const L = getLayer(drag.id);
  if (!L) { drag = null; return; }
  const p = toOut(e);
  const f = e.shiftKey ? 0.25 : 1;
  const dx = (p[0] - drag.last[0]) * f, dy = (p[1] - drag.last[1]) * f;
  drag.last = p;
  if (!dx && !dy) return;
  if (!drag.moved) { pushUndo(); drag.moved = true; }
  const pts = pointsOf(L);
  if (drag.point != null) {
    const pt = pts[drag.point];
    drag.raw[0] += dx; drag.raw[1] += dy;
    let pos = drag.raw;
    if (drag.link) {
      const target = snapPoint(L, drag.raw, new Set([pt, ...drag.links]));
      if (target) pos = target;
    }
    const nx = r2(pos[0]), ny = r2(pos[1]);
    for (const q of [pt, ...drag.links]) { q[0] = nx; q[1] = ny; }
  } else {
    for (const q of pts) { q[0] = r2(q[0] + dx); q[1] = r2(q[1] + dy); }
  }
  changed({ coords: true });
});

window.addEventListener('mouseup', () => {
  if (drag && drag.pan) ovc.style.cursor = 'default';
  if (drag && drag.content && drag.moved) refreshFraming();
  drag = null;
});

ovc.addEventListener('dblclick', (e) => {
  const L = getLayer(sel.id);
  if (!L || L.kind !== 'mask' || L.locked) return;
  const p = toOut(e);
  const edge = nearestEdge(L.points, p);
  if (edge.dist > pxToOut(12)) return;
  pushUndo();
  L.points.splice(edge.index + 1, 0, edge.point.map(r2));
  sel.point = edge.index + 1;
  changed({ structure: true });
});

ovc.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const L = getLayer(sel.id);
  if (!L || L.kind !== 'mask' || L.locked) return;
  const i = nearestPoint(L.points, toOut(e), pxToOut(10));
  if (i < 0) return;
  if (L.points.length <= 3) { toast('A mask needs at least 3 points', 'warn'); return; }
  pushUndo();
  L.points.splice(i, 1);
  sel.point = null;
  changed({ structure: true });
});

// ============================================================ keyboard
window.addEventListener('keydown', (e) => {
  const a = document.activeElement;
  const typing = a && ((a.tagName === 'INPUT' && !['checkbox', 'range', 'color', 'button'].includes(a.type))
    || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
  if ($('#helpDlg').open) return;

  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); saveProject(e.shiftKey); }
    else if (k === 'o') { e.preventDefault(); openProject(); }
    else if (!typing && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (!typing && k === 'y') { e.preventDefault(); redo(); }
    else if (!typing && k === 'd') { e.preventDefault(); duplicateSelected(); }
    else if (!typing && k === '0') { e.preventDefault(); fitView(); }
    else if (!typing && (k === '=' || k === '+')) { e.preventDefault(); zoomView(1.25); }
    else if (!typing && k === '-') { e.preventDefault(); zoomView(0.8); }
    return;
  }
  if (typing) return;

  const L = getLayer(sel.id);
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key]) {
    if (!L) return;
    e.preventDefault();
    if (L.locked) { toast(`${L.name} is locked`, 'warn'); return; }
    const step = e.shiftKey ? 10 : e.altKey ? 0.25 : 1;
    const [dx, dy] = arrows[e.key];
    pushUndo(`nudge:${L.id}:${sel.point}`);
    const pts = pointsOf(L);
    const idx = sel.point != null ? [sel.point] : pts.map((_, i) => i);
    const extra = sel.point != null && linkCorners ? linkedPoints(L, sel.point) : [];
    for (const q of [...idx.map((i) => pts[i]), ...extra]) { q[0] = r2(q[0] + dx * step); q[1] = r2(q[1] + dy * step); }
    changed({ coords: true });
    return;
  }
  if (e.key === 'Tab' && L) {
    e.preventDefault();
    const n = pointsOf(L).length;
    const p = sel.point == null ? (e.shiftKey ? n - 1 : 0) : (sel.point + (e.shiftKey ? n - 1 : 1)) % n;
    setSelection(L.id, p);
    return;
  }
  if (/^[1-9]$/.test(e.key) && L && +e.key <= pointsOf(L).length) { setSelection(L.id, +e.key - 1); return; }
  if (e.key === 'Escape') { if (sel.point != null) setSelection(sel.id, null); else setSelection(null); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    if (L && L.kind === 'mask' && sel.point != null && L.points.length > 3) {
      pushUndo(); L.points.splice(sel.point, 1); sel.point = null; changed({ structure: true });
    } else if (L) deleteSelected();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'h' && L) { pushUndo(); L.visible = !L.visible; changed({ structure: true }); }
  else if (k === 'g') { state.showGuides = !state.showGuides; changed(); renderToolbar(); }
  else if (k === 'b') { toggleBlackout(); }
});

// ============================================================ layer operations
function addLayer(L) {
  pushUndo();
  state.layers.push(L);
  sel = { id: L.id, point: null };
  changed({ structure: true });
}

function duplicateSelected() {
  const L = getLayer(sel.id);
  if (!L) return;
  const c = clone(L);
  c.id = uid();
  c.name = `${L.name} copy`;
  const off = pxToOut(20);
  for (const p of pointsOf(c)) { p[0] = r2(p[0] + off); p[1] = r2(p[1] + off); }
  pushUndo();
  state.layers.splice(state.layers.indexOf(L) + 1, 0, c);
  sel = { id: c.id, point: null };
  changed({ structure: true });
}

function deleteSelected() {
  const L = getLayer(sel.id);
  if (!L) return;
  pushUndo();
  state.layers = state.layers.filter((x) => x !== L);
  sel = { id: null, point: null };
  changed({ structure: true });
  toast(`Deleted ${L.name} (Ctrl+Z to undo)`);
}

function moveSelected(dir) {
  const L = getLayer(sel.id);
  if (!L) return;
  const i = state.layers.indexOf(L), j = i + dir;
  if (j < 0 || j >= state.layers.length) return;
  pushUndo();
  [state.layers[i], state.layers[j]] = [state.layers[j], state.layers[i]];
  changed({ structure: true });
}

function layerSubtitle(L) {
  if (L.kind === 'mask') return `${L.invert ? 'Inverted mask' : 'Mask'} · ${L.points.length} points`;
  const c = L.content || {};
  const join = L.group ? `Joined ${L.group} · ` : '';
  if (c.type === 'image' || c.type === 'video') return `${join}${c.type === 'video' ? 'Video' : 'Image'} · ${c.name || ''}`;
  if (c.type === 'slideshow') return `${join}Slideshow · ${c.name || ''} (${(c.files || []).length})`;
  return join + ((CONTENT[c.id] || {}).name || 'Pattern');
}

function renderLayers() {
  const ul = $('#layers');
  ul.replaceChildren();
  if (!state.layers.length) {
    ul.append(el('li', { class: 'empty' }, 'No layers yet. Add a surface to start.'));
    return;
  }
  for (let i = state.layers.length - 1; i >= 0; i--) {
    const L = state.layers[i];
    const swatch = L.kind === 'quad'
      ? el('span', { class: 'swatch', style: `background:${L.color}` })
      : el('span', { class: 'swatch mask' });
    const toggle = (prop, title) => (e) => {
      e.stopPropagation(); pushUndo(); L[prop] = !L[prop]; changed({ structure: true });
    };
    ul.append(el('li', {
      class: `layer${L.id === sel.id ? ' selected' : ''}${L.visible ? '' : ' hidden-layer'}`,
      onclick: () => setSelection(L.id),
    },
    swatch,
    el('span', { class: 'lname' }, L.name, el('small', {}, layerSubtitle(L))),
    el('button', { class: 'icon', title: L.visible ? 'Hide (H)' : 'Show (H)', onclick: toggle('visible') }, L.visible ? '👁' : '◌'),
    el('button', { class: 'icon', title: L.locked ? 'Unlock' : 'Lock', onclick: toggle('locked') }, L.locked ? '🔒' : '🔓')));
  }
  const selLi = ul.querySelector('.selected');
  if (selLi) selLi.scrollIntoView({ block: 'nearest' });
}

// ============================================================ inspector
let coordInputs = [];

function field(label, input) { return el('label', { class: 'field' }, el('span', {}, label), input); }

function rangeField(label, min, max, step, value, fmt, onInput) {
  const out = el('span', { class: 'val' }, fmt(value));
  const r = el('input', { type: 'range', min, max, step, value });
  r.addEventListener('input', () => { out.textContent = fmt(+r.value); onInput(+r.value); });
  return field(label, el('div', { class: 'range' }, r, out));
}

function patternOptions(selectedId, groups) {
  const byGroup = new Map();
  for (const d of CONTENT_LIST) {
    if (groups && !groups.includes(d.group)) continue;
    if (!byGroup.has(d.group)) byGroup.set(d.group, []);
    byGroup.get(d.group).push(d);
  }
  return [...byGroup].map(([g, items]) => el('optgroup', { label: g },
    items.map((d) => el('option', { value: `pattern:${d.id}`, selected: d.id === selectedId }, d.name))));
}

function renderInspector() {
  const box = $('#inspector');
  box.replaceChildren();
  coordInputs = [];
  const L = getLayer(sel.id);
  if (!L) {
    box.append(el('p', { class: 'empty' }, 'Select a surface or mask in the preview or the layer list to edit it.'));
    return;
  }
  const edit = (tag, fn, opts = { layers: true }) => { pushUndo(`${tag}:${L.id}`); fn(); changed(opts); };

  box.append(field('Name', el('input', {
    type: 'text', value: L.name, spellcheck: 'false',
    oninput: (e) => edit('name', () => { L.name = e.target.value; }),
  })));

  if (L.kind === 'quad') {
    const c = L.content || {};
    const contentSel = el('select', {},
      patternOptions(c.type === 'pattern' ? c.id : null),
      el('optgroup', { label: 'Media' },
        el('option', { value: 'image', selected: c.type === 'image' }, 'Image file…'),
        el('option', { value: 'video', selected: c.type === 'video' }, 'Video file…'),
        el('option', { value: 'slideshow', selected: c.type === 'slideshow' }, 'Photo slideshow (folder)…')));
    contentSel.addEventListener('change', async () => {
      const v = contentSel.value;
      if (v.startsWith('pattern:')) {
        edit('content', () => { L.content = { type: 'pattern', id: v.slice(8) }; syncGroup(L); }, { structure: true });
      } else {
        await chooseMedia(L, v);
      }
    });
    box.append(field('Content', contentSel));

    // Join: surfaces in the same group show one picture spread across all of them
    const joinSel = el('select', {},
      el('option', { value: '', selected: !L.group }, 'Not joined (own picture)'),
      GROUPS.map((g) => {
        const n = groupMembers(g).filter((o) => o !== L).length;
        return el('option', { value: g, selected: L.group === g }, `Group ${g}${n ? ` (with ${n} other${n > 1 ? 's' : ''})` : ''}`);
      }));
    joinSel.addEventListener('change', () => edit('join', () => {
      const g = joinSel.value || null;
      const others = groupMembers(g).filter((o) => o !== L);
      L.group = g;
      if (others.length) L.content = clone(others[0].content); // adopt the group's picture
    }, { structure: true }));
    box.append(field('Join', joinSel));
    if (L.group && groupMembers(L.group).length < 2) {
      box.append(el('small', { class: 'muted' }, `Now select another surface and set its Join to Group ${L.group} too.`));
    }

    // per-content settings (e.g. banner text, light layout)
    const cdef = c.type === 'pattern' ? CONTENT[c.id] : null;
    if (cdef && cdef.params.length) {
      const vals = window.Mapper.util.resolveParams(cdef, c.params);
      const setParam = (key, v) => edit(`param-${key}`, () => {
        L.content = { ...L.content, params: { ...(L.content.params || {}), [key]: v } };
        syncGroup(L);
      }, {});
      for (const prm of cdef.params) {
        if (prm.type === 'select') {
          const s = el('select', {}, prm.options.map(([v, lbl]) => el('option', { value: v, selected: vals[prm.key] === v }, lbl)));
          s.addEventListener('change', () => setParam(prm.key, s.value));
          box.append(field(prm.label, s));
        } else if (prm.type === 'number') {
          box.append(rangeField(prm.label, prm.min, prm.max, prm.step || 1, vals[prm.key], (v) => String(v), (v) => setParam(prm.key, v)));
        } else if (prm.type === 'color') {
          box.append(field(prm.label, el('input', {
            type: 'color', value: vals[prm.key] || '#ffffff', class: 'color',
            oninput: (e) => setParam(prm.key, e.target.value),
          })));
        } else if (prm.type === 'file') {
          const cur = vals[prm.key] || '';
          const name = cur ? cur.split(/[\\/]/).pop() : 'none';
          box.append(field(prm.label, el('div', { class: 'filepick' },
            el('span', { class: 'fname', title: cur || '' }, name),
            el('button', { class: 'small', onclick: async () => { const f = await api.pickTextFile(); if (f) setParam(prm.key, f); renderInspector(); } }, 'Choose…'),
            cur ? el('button', { class: 'small', title: 'Stop using this file', onclick: () => { setParam(prm.key, ''); renderInspector(); } }, '✕') : null)));
        } else {
          box.append(field(prm.label, el('input', {
            type: 'text', value: vals[prm.key] ?? '', spellcheck: 'false',
            oninput: (e) => setParam(prm.key, e.target.value),
          })));
        }
      }
    }

    if (c.type === 'slideshow') {
      const setSS = (key, v) => edit(`ss-${key}`, () => { L.content = { ...L.content, [key]: v }; syncGroup(L); }, {});
      const sel2 = (label, key, def, opts) => {
        const s = el('select', {}, opts.map(([v, lbl]) => el('option', { value: v, selected: (c[key] ?? def) === v }, lbl)));
        s.addEventListener('change', () => setSS(key, s.value));
        box.append(field(label, s));
      };
      box.append(field('Folder', el('div', {},
        el('div', { class: 'file', title: c.folder || '', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' },
          c.folder ? `${c.name} (${(c.files || []).length} photos)` : '(none)'),
        el('div', { class: 'row', style: 'margin-top:4px' },
          el('button', { class: 'small', onclick: () => chooseMedia(L, 'slideshow') }, 'Change…'),
          el('button', { class: 'small', title: 'Pick up photos added to the folder since', onclick: () => rescanFolder(L) }, 'Reload')))));
      sel2('Layout', 'layout', 'single', [['single', 'One photo at a time'], ['grid', 'Grid of 4'], ['polaroids', 'Scattered polaroids']]);
      sel2('Transition', 'transition', 'kenburns', [['kenburns', 'Slow zoom & pan'], ['fade', 'Crossfade'], ['cut', 'Cut']]);
      box.append(rangeField('Seconds per photo', 2, 60, 1, c.seconds ?? 8, (v) => `${v}s`, (v) => setSS('seconds', v)));
      sel2('Order', 'order', 'shuffle', [['shuffle', 'Shuffle'], ['name', 'By file name']]);
      sel2('Surfaces', 'spread', 'different', [['different', 'Different photos on each'], ['same', 'Same photo on all']]);
      sel2('Fit', 'fit', 'cover', [['cover', 'Fill (crop)'], ['contain', 'Fit (letterbox)'], ['stretch', 'Stretch']]);
      box.append(el('button', {
        class: 'small', style: 'margin:4px 0 8px',
        title: 'Every surface gets this slideshow, each showing different photos',
        onclick: () => {
          pushUndo();
          for (const o of state.layers) if (o.kind === 'quad' && o !== L && !o.locked) o.content = clone(L.content);
          changed({ structure: true });
          toast('Slideshow set on every surface');
        },
      }, 'Use this slideshow on every surface'));
    }

    if (c.type === 'image' || c.type === 'video') {
      box.append(field('File', el('div', { class: 'row' },
        el('span', { class: 'file grow', title: c.path || '' }, c.name || '(none)'),
        el('button', { class: 'small', onclick: () => chooseMedia(L, c.type) }, 'Change…'))));
      const fitSel = el('select', {},
        ['cover', 'contain', 'stretch'].map((f) => el('option', { value: f, selected: (c.fit || 'cover') === f },
          { cover: 'Fill (crop)', contain: 'Fit (letterbox)', stretch: 'Stretch' }[f])));
      fitSel.addEventListener('change', () => edit('fit', () => { L.content.fit = fitSel.value; syncGroup(L); }));
      box.append(field('Fit', fitSel));
    }

    box.append(field('Color', el('input', {
      type: 'color', value: L.color,
      oninput: (e) => edit('color', () => { L.color = e.target.value; }),
    })));
    box.append(rangeField('Opacity', 0, 1, 0.01, L.opacity, (v) => `${Math.round(v * 100)}%`,
      (v) => edit('opacity', () => { L.opacity = v; }, {})));
    box.append(rangeField('Brightness', 0, 2, 0.01, L.brightness, (v) => `${Math.round(v * 100)}%`,
      (v) => edit('brightness', () => { L.brightness = v; }, {})));
    box.append(rangeField('Edge feather', 0, 0.5, 0.005, L.feather, (v) => `${Math.round(v * 200)}%`,
      (v) => edit('feather', () => { L.feather = v; }, {})));

    // framing: move / zoom / rotate the picture inside the surface without moving the surface
    const cr = L.crop || { zoom: 1, x: 0, y: 0, rot: 0 };
    box.append(el('h4', {}, 'Framing the content'));
    box.append(el('small', { class: 'muted' }, 'Or Alt+drag inside the surface to slide it, Alt+scroll to zoom it.'));
    const fr = (label, key, min, max, step, fmt) => {
      const f = rangeField(label, min, max, step, cr[key] ?? (key === 'zoom' ? 1 : 0), fmt,
        (v) => edit(`crop-${key}`, () => { cropOf(L)[key] = v; }, {}));
      framingInputs[key] = { input: f.querySelector('input[type=range]'), out: f.querySelector('.val'), fmt };
      return f;
    };
    framingInputs = {};
    box.append(fr('Zoom', 'zoom', 0.1, 4, 0.01, (v) => `${Math.round(v * 100)}%`));
    box.append(fr('Move left / right', 'x', -1, 1, 0.005, (v) => `${Math.round(v * 100)}%`));
    box.append(fr('Move up / down', 'y', -1, 1, 0.005, (v) => `${Math.round(v * 100)}%`));
    box.append(fr('Rotate', 'rot', -180, 180, 1, (v) => `${Math.round(v)}°`));
    box.append(el('div', { class: 'row', style: 'margin:2px 0 8px' },
      el('button', { class: 'small', onclick: () => edit('crop-reset', () => { L.crop = null; }, { structure: true }) }, 'Reset framing')));
  }

  // a surface with corners outside the projection can be pulled back in
  const outside = L.kind && pointsOf(L).some(([x, y]) => x < 0 || y < 0 || x > state.output.width || y > state.output.height);
  if (outside) {
    box.append(el('div', { class: 'row', style: 'margin:4px 0 8px' },
      el('button', {
        class: 'small', title: 'Move any corner that is outside the projection to its nearest edge',
        onclick: () => edit('pull-in', () => {
          for (const q of pointsOf(L)) { q[0] = Math.max(0, Math.min(state.output.width, q[0])); q[1] = Math.max(0, Math.min(state.output.height, q[1])); }
        }, { structure: true }),
      }, 'Pull corners back inside')));
  }
  if (L.kind === 'quad') {
  } else {
    box.append(field('Invert', el('label', { class: 'chk' },
      el('input', { type: 'checkbox', checked: L.invert, onchange: (e) => edit('invert', () => { L.invert = e.target.checked; }) }),
      'Black out everything outside')));
    box.append(rangeField('Feather', 0, 60, 0.5, L.feather, (v) => `${v}px`,
      (v) => edit('feather', () => { L.feather = v; }, {})));
  }

  box.append(field('', el('div', { class: 'checks' },
    el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: L.visible, onchange: (e) => edit('vis', () => { L.visible = e.target.checked; }, { structure: true }) }), 'Visible'),
    el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: L.locked, onchange: (e) => edit('lock', () => { L.locked = e.target.checked; }, { structure: true }) }), 'Locked'))));

  // ---- points
  const pts = pointsOf(L);
  box.append(el('h4', {}, L.kind === 'quad' ? 'Corners (output pixels)' : `Points (${pts.length})`));
  const grid = el('div', { class: 'corners' }, el('span'), el('span', { class: 'hdr' }, 'X'), el('span', { class: 'hdr' }, 'Y'));
  const list = L.kind === 'quad' ? pts.map((_, i) => i) : (sel.point != null ? [sel.point] : []);
  for (const i of list) {
    const badge = el('span', {
      class: `cbadge${sel.point === i ? ' active' : ''}`,
      style: `background:${L.kind === 'quad' ? CORNER_COLORS[i] : '#ff3df0'}`,
      title: 'Select this point', onclick: () => setSelection(L.id, i),
    }, String(i + 1));
    const mk = (axis) => {
      const inp = el('input', { type: 'number', step: '0.25', value: pts[i][axis] });
      inp.addEventListener('input', () => {
        const v = parseFloat(inp.value);
        if (!Number.isFinite(v)) return;
        edit(`pt${i}${axis}`, () => { pointsOf(L)[i][axis] = v; }, {});
      });
      inp.addEventListener('focus', () => { if (sel.point !== i) setSelection(L.id, i); });
      return inp;
    };
    const ix = mk(0), iy = mk(1);
    coordInputs.push({ i, ix, iy, badge });
    grid.append(badge, ix, iy);
  }
  if (L.kind === 'mask' && sel.point == null) {
    box.append(el('small', { class: 'muted' }, 'Click a point to edit its coordinates. Double-click an edge to add a point, right-click a point to remove it.'));
  } else box.append(grid);

  // ---- transforms
  const transform = (fn) => () => { if (L.locked) return toast(`${L.name} is locked`, 'warn'); pushUndo(); fn(); changed({ structure: true }); };
  const resetRect = () => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const r = rect(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0);
    if (L.kind === 'quad') L.corners = r; else L.points = r;
  };
  const btns = el('div', { class: 'btnrow' }, el('button', { onclick: transform(resetRect), title: 'Square the shape back to its bounding box' }, 'Reset to rectangle'));
  if (L.kind === 'quad') {
    btns.append(
      el('button', { title: 'Rotate content 90° clockwise', onclick: transform(() => { const c = L.corners; L.corners = [c[3], c[0], c[1], c[2]]; }) }, 'Rotate ↻'),
      el('button', { title: 'Mirror content horizontally', onclick: transform(() => { const c = L.corners; L.corners = [c[1], c[0], c[3], c[2]]; }) }, 'Flip ↔'),
      el('button', { title: 'Mirror content vertically', onclick: transform(() => { const c = L.corners; L.corners = [c[3], c[2], c[1], c[0]]; }) }, 'Flip ↕'),
      el('button', { title: 'Stretch to fill the whole projector frame', onclick: transform(() => { const { width: W, height: H } = state.output; L.corners = rect(0, 0, W, H); }) }, 'Full frame'));
  }
  box.append(btns);
}

function refreshCoords() {
  const L = getLayer(sel.id);
  if (!L) return;
  if (L.kind === 'mask' && coordInputs.length !== (sel.point != null ? 1 : 0)) { renderInspector(); return; }
  if (L.kind === 'mask' && coordInputs[0] && coordInputs[0].i !== sel.point) { renderInspector(); return; }
  const pts = pointsOf(L);
  for (const { i, ix, iy, badge } of coordInputs) {
    if (!pts[i]) continue;
    if (document.activeElement !== ix) ix.value = pts[i][0];
    if (document.activeElement !== iy) iy.value = pts[i][1];
    badge.classList.toggle('active', sel.point === i);
  }
}

async function chooseMedia(L, kind) {
  if (kind === 'slideshow') {
    const r = await api.pickPhotoFolder();
    if (!r) { renderInspector(); return; }
    if (!r.files.length) { toast(`No photos found in ${r.name}`, 'warn'); renderInspector(); return; }
    pushUndo();
    const prev = L.content && L.content.type === 'slideshow' ? L.content : {};
    L.content = {
      layout: 'single', transition: 'kenburns', seconds: 8, order: 'shuffle', spread: 'different', fit: 'cover',
      ...prev, type: 'slideshow', folder: r.folder, name: r.name, files: r.files,
    };
    syncGroup(L);
    changed({ structure: true });
    toast(`${r.files.length} photos from ${r.name}`);
    return;
  }
  const r = await api.pickMedia(kind);
  if (!r) { renderInspector(); return; }
  pushUndo();
  L.content = { type: kind, url: r.url, path: r.path, name: r.name, fit: (L.content && L.content.fit) || 'cover' };
  syncGroup(L);
  changed({ structure: true });
}

// Re-read a slideshow folder; updates every surface that uses the same folder.
async function rescanFolder(L) {
  const r = await api.scanPhotoFolder(L.content.folder);
  if (!r) { toast('That folder can no longer be found', 'error'); return; }
  pushUndo();
  for (const o of state.layers) {
    if (o.kind === 'quad' && o.content && o.content.type === 'slideshow' && o.content.folder === r.folder) o.content = { ...o.content, files: r.files };
  }
  changed({ structure: true });
  toast(`${r.files.length} photos in ${r.name}`);
}

// ============================================================ toolbar
function renderToolbar() {
  const rs = $('#resSel');
  const cur = `${state.output.width}x${state.output.height}`;
  const presets = [...RES_PRESETS];
  if (!presets.some((p) => `${p.w}x${p.h}` === cur)) presets.push({ w: state.output.width, h: state.output.height, label: `Custom · ${state.output.width}×${state.output.height}` });
  rs.replaceChildren(...presets.map((p) => el('option', { value: `${p.w}x${p.h}`, selected: `${p.w}x${p.h}` === cur }, p.label)));

  const gs = $('#globalSel');
  gs.replaceChildren(el('option', { value: '' }, 'Off (show mapping)'), ...patternOptions(state.globalPattern, ['Test patterns', 'Solid colors']));
  gs.value = state.globalPattern ? `pattern:${state.globalPattern}` : '';

  $('#chkGuides').checked = state.showGuides;
  $('#btnBlackout').classList.toggle('on-air', state.blackout);
  $('#btnBlackout').textContent = state.blackout ? 'Blacked out' : 'Blackout';
}

function renderDisplays(list) {
  displays = list;
  const ds = $('#displaySel');
  const prev = ds.value;
  ds.replaceChildren(...list.map((d) => el('option', { value: d.id },
    `${d.index}: ${d.pixels.width}×${d.pixels.height}${d.primary ? ' (main)' : ''}${d.label && !/^Display/.test(d.label) ? ` · ${d.label}` : ''}`)));
  const ext = list.find((d) => !d.primary);
  if (list.some((d) => String(d.id) === prev)) ds.value = prev;
  else if (ext) ds.value = ext.id;
  checkDisplayMatch();
}

function checkDisplayMatch() {
  const d = displays.find((x) => String(x.id) === $('#displaySel').value);
  if (!d || d.primary) return;
  if (d.pixels.width !== state.output.width || d.pixels.height !== state.output.height) {
    toast(`The projector display runs at ${d.pixels.width}×${d.pixels.height}, but the mapping is ${state.output.width}×${state.output.height}. For pixel-perfect output, set Windows to ${state.output.width}×${state.output.height} or change Resolution.`, 'warn');
  }
}

function setOutputOpen(open) {
  outputOpen = open;
  $('#btnOutput').textContent = open ? 'Close output' : 'Open output';
  $('#btnOutput').classList.toggle('primary', !open);
  updateBadges();
}

function toggleBlackout() { state.blackout = !state.blackout; liveChanged(); }

$('#btnOutput').addEventListener('click', async () => {
  if (outputOpen) { await api.closeOutput(); setOutputOpen(false); return; }
  const id = Number($('#displaySel').value);
  const r = await api.openOutput(Number.isFinite(id) ? id : undefined);
  setOutputOpen(r.open);
  schedulePush();
  if (!r.external) toast('Only one display found, so the output opened in a window. Connect the projector over HDMI and choose Extend (Win+P).', 'warn');
});
$('#displaySel').addEventListener('change', async () => {
  checkDisplayMatch();
  if (outputOpen) { const r = await api.openOutput(Number($('#displaySel').value)); setOutputOpen(r.open); schedulePush(); }
});
$('#resSel').addEventListener('change', () => {
  const [w, h] = $('#resSel').value.split('x').map(Number);
  if (w === state.output.width && h === state.output.height) return;
  pushUndo();
  const fx = w / state.output.width, fy = h / state.output.height;
  for (const L of state.layers) for (const p of pointsOf(L)) { p[0] = r2(p[0] * fx); p[1] = r2(p[1] * fy); }
  state.output = { width: w, height: h };
  changed({ structure: true });
  layoutStage();
  renderToolbar();
  checkDisplayMatch();
});
$('#globalSel').addEventListener('change', () => {
  const v = $('#globalSel').value;
  state.globalPattern = v ? v.slice(8) : null;
  liveChanged();
});
$('#chkGuides').addEventListener('change', (e) => { state.showGuides = e.target.checked; changed(); });
$('#btnBlackout').addEventListener('click', toggleBlackout);
$('#btnUndo').addEventListener('click', undo);
$('#btnRedo').addEventListener('click', redo);
$('#btnHelp').addEventListener('click', () => $('#helpDlg').showModal());

$('#btnAddSurface').addEventListener('click', () => addLayer(makeSurface()));
$('#btnAddMask').addEventListener('click', () => addLayer(makeMask()));
$('#btnDup').addEventListener('click', duplicateSelected);
$('#btnDelete').addEventListener('click', deleteSelected);
$('#btnUp').addEventListener('click', () => moveSelected(1));
$('#btnDown').addEventListener('click', () => moveSelected(-1));
$('#allSel').replaceChildren(el('option', { value: '' }, 'Set content…'), ...patternOptions(null));
$('#allSel').addEventListener('change', () => {
  const v = $('#allSel').value;
  $('#allSel').value = '';
  if (!v) return;
  pushUndo();
  for (const L of state.layers) if (L.kind === 'quad') L.content = { type: 'pattern', id: v.slice(8) };
  changed({ structure: true });
});

// ============================================================ templates
// Layer sets laid out on a 1280×720 canvas and scaled to the current output.
// They're starting points: drag the corners onto your real house afterwards.
const pat = (id, params = {}) => ({ type: 'pattern', id, params });
const TEMPLATES = {
  'xmas-wall': {
    name: 'Christmas wall',
    layers: [
      // full projector frame: snow falling on black, behind everything else
      { name: 'Snow (whole wall)', corners: [[0, 0], [1280, 0], [1280, 720], [0, 720]], content: pat('xmas-snow', { sky: 'black', drift: 'off', amount: 'light' }), color: '#4cc3ff' },
      { name: 'Window', corners: [[90, 190], [450, 190], [450, 640], [90, 640]], content: pat('xmas-windowview'), color: '#ffd24d' },
      { name: 'Banner', corners: [[475, 230], [815, 230], [815, 430], [475, 430]], content: pat('xmas-banner', { text: 'Merry|Christmas', background: 'clear' }), color: '#ff9f43' },
      { name: 'Tree', corners: [[830, 140], [1220, 140], [1220, 715], [830, 715]], content: pat('xmas-tree', { sky: 'clear' }), color: '#3ddc84' },
      { name: 'Garland', corners: [[0, 0], [1280, 0], [1280, 120], [0, 120]], content: pat('xmas-garland'), color: '#ff5c8a' },
    ],
  },
  'xmas-presents': {
    // each box: a front face, plus the top face (lid) carrying the bow
    name: 'Christmas presents (3 boxes, front + top)',
    layers: [
      { name: 'Box 1 front', corners: [[180, 420], [450, 420], [450, 660], [180, 660]], content: pat('xmas-gift', { wrap: 'red', bow: 'off' }), color: '#ff5c8a' },
      { name: 'Box 1 top', corners: [[215, 350], [485, 350], [450, 420], [180, 420]], content: pat('xmas-gift', { wrap: 'red' }), color: '#ff5c8a' },
      { name: 'Box 2 front', corners: [[540, 330], [770, 330], [770, 660], [540, 660]], content: pat('xmas-gift', { wrap: 'green', bow: 'off' }), color: '#3ddc84' },
      { name: 'Box 2 top', corners: [[570, 275], [800, 275], [770, 330], [540, 330]], content: pat('xmas-gift', { wrap: 'green' }), color: '#3ddc84' },
      { name: 'Box 3 front', corners: [[860, 500], [1060, 500], [1060, 660], [860, 660]], content: pat('xmas-gift', { wrap: 'blue', bow: 'off' }), color: '#4cc3ff' },
      { name: 'Box 3 top', corners: [[885, 455], [1085, 455], [1060, 500], [860, 500]], content: pat('xmas-gift', { wrap: 'blue' }), color: '#4cc3ff' },
    ],
  },
  'hw-wall': {
    name: 'Halloween wall',
    layers: [
      { name: 'Spooky night (whole wall)', corners: [[0, 0], [1280, 0], [1280, 720], [0, 720]], content: pat('hw-night'), color: '#bf5af2' },
      { name: 'Eyes (left)', corners: [[30, 60], [380, 60], [380, 380], [30, 380]], content: pat('hw-eyes', { amount: 'few', bg: 'clear' }), color: '#ffd24d' },
      { name: 'Ghosts', corners: [[420, 40], [860, 40], [860, 400], [420, 400]], content: pat('hw-ghosts', { bg: 'clear' }), color: '#4cc3ff' },
      { name: "Jack-o'-lantern", corners: [[480, 420], [800, 420], [800, 710], [480, 710]], content: pat('hw-pumpkin', { bg: 'clear' }), color: '#ff9f43' },
    ],
  },
  'dim-cube': {
    // a box seen corner-on: top lid plus two side faces. Moving light shades each face differently
    name: '3D box illusion (top + 2 sides)',
    layers: [
      { name: 'Box top', corners: [[640, 170], [880, 270], [640, 370], [400, 270]], content: pat('dim-light', { face: 'top' }), color: '#ffd24d' },
      { name: 'Box left side', corners: [[400, 270], [640, 370], [640, 650], [400, 550]], content: pat('dim-light', { face: 'left' }), color: '#4cc3ff' },
      { name: 'Box right side', corners: [[640, 370], [880, 270], [880, 550], [640, 650]], content: pat('dim-light', { face: 'right' }), color: '#ff5c8a' },
    ],
  },
  'art-gallery': {
    name: 'Art gallery wall (4 framed paintings)',
    layers: [
      { name: 'Painting: Van Gogh', corners: [[80, 150], [500, 150], [500, 480], [80, 480]], content: pat('art-vangogh', { frame: 'gold' }), color: '#ffd24d' },
      { name: 'Painting: Monet', corners: [[560, 110], [880, 110], [880, 330], [560, 330]], content: pat('art-monet', { frame: 'gold' }), color: '#3ddc84' },
      { name: 'Painting: Mondrian', corners: [[560, 370], [800, 370], [800, 610], [560, 610]], content: pat('art-mondrian', { frame: 'black' }), color: '#ff5c8a' },
      { name: 'Painting: Hokusai', corners: [[860, 380], [1220, 380], [1220, 620], [860, 620]], content: pat('art-hokusai', { frame: 'wood' }), color: '#4cc3ff' },
    ],
  },
  'dim-hole': {
    name: 'Hole in the wall (3D room)',
    layers: [
      { name: 'Hollow room', corners: [[290, 110], [990, 110], [990, 610], [290, 610]], content: pat('dim-room'), color: '#4cc3ff' },
    ],
  },
  'nat-waterfall': {
    name: 'Waterfall split over two panels (joined)',
    layers: [
      { name: 'Waterfall left', corners: [[120, 60], [640, 60], [640, 680], [120, 680]], content: pat('nat-waterfall'), color: '#4cc3ff', group: 'A' },
      { name: 'Waterfall right', corners: [[640, 60], [1160, 60], [1160, 680], [640, 680]], content: pat('nat-waterfall'), color: '#3ddc84', group: 'A' },
    ],
  },
};

$('#templateSel').replaceChildren(el('option', { value: '' }, 'Choose…'),
  ...Object.entries(TEMPLATES).map(([id, tp]) => el('option', { value: id }, tp.name)));
// A template's group letter is mapped to a letter not already used in the project, so adding
// the same template twice (or next to your own joined surfaces) never merges them by accident.
function freeGroup(letter, m) { // m: this add's letter mapping
  if (!m[letter]) {
    const used = new Set(state.layers.map((L) => L.group).filter(Boolean).concat(Object.values(m)));
    m[letter] = GROUPS.find((g) => !used.has(g)) || letter;
  }
  return m[letter];
}
$('#templateSel').addEventListener('change', () => {
  const tp = TEMPLATES[$('#templateSel').value];
  $('#templateSel').value = '';
  if (!tp) return;
  pushUndo();
  const fx = state.output.width / 1280, fy = state.output.height / 720;
  const firstNew = state.layers.length;
  const gmap = {};
  for (const t of tp.layers) {
    if (t.kind === 'mask') {
      state.layers.push({
        id: uid(), kind: 'mask', name: t.name, points: t.points.map(([x, y]) => [r2(x * fx), r2(y * fy)]),
        feather: 0, invert: false, visible: true, locked: false,
      });
      continue;
    }
    state.layers.push({
      id: uid(), kind: 'quad', name: t.name, color: t.color,
      corners: t.corners.map(([x, y]) => [r2(x * fx), r2(y * fy)]),
      content: clone(t.content), opacity: 1, brightness: 1, feather: 0, visible: true, locked: false,
      group: t.group ? freeGroup(t.group, gmap) : null,
    });
  }
  sel = { id: state.layers[firstNew].id, point: null };
  changed({ structure: true });
  toast(`Added "${tp.name}". Drag each surface's corners onto your house, and delete any you don't need.`, 'ok');
});

// ============================================================ project files
async function saveProject(saveAs) {
  try {
    const p = await api.saveProject(JSON.stringify(serialize(), null, 2), saveAs ? null : projectPath);
    if (!p) return;
    projectPath = p;
    dirty = false;
    updateTitle();
    scheduleAutosave();
    toast(`Saved ${p.split(/[\\/]/).pop()}`, 'ok');
  } catch (e) { toast(`Save failed: ${cleanErr(e)}`, 'error'); }
}

async function openProject() {
  if (dirty && state.layers.length && !confirm('Discard unsaved changes and open another project?')) return;
  try {
    const r = await api.openProject();
    if (!r) return;
    const data = JSON.parse(r.data);
    if (!data || !Array.isArray(data.layers)) throw new Error('Not a WallCaster project');
    loadState(data);
    projectPath = r.path;
    afterLoad();
    dirty = false;
    updateTitle();
    toast(`Opened ${r.path.split(/[\\/]/).pop()}`, 'ok');
  } catch (e) { toast(`Could not open project: ${cleanErr(e)}`, 'error'); }
}

function newProject() {
  if (dirty && state.layers.length && !confirm('Discard unsaved changes and start a new project?')) return;
  loadState(null);
  state.layers.push(makeSurface());
  projectPath = null;
  afterLoad();
  dirty = false;
  updateTitle();
}

function afterLoad() {
  renderToolbar();
  renderLayers();
  renderInspector();
  layoutStage();
  schedulePush();
  scheduleAutosave();
  updateBadges();
}

$('#btnNew').addEventListener('click', newProject);
$('#btnOpen').addEventListener('click', openProject);
$('#btnSave').addEventListener('click', () => saveProject(false));
$('#btnSaveAs').addEventListener('click', () => saveProject(true));

// ============================================================ projector (ADB)
// Optional: mapping only needs HDMI. Users whose projector can't enable ADB hide this.
let adbEnabled = localStorage.getItem('wallcaster.adb') !== 'off';
function applyAdbEnabled() {
  document.body.classList.toggle('no-adb', !adbEnabled);
  $('#chkAdb').checked = adbEnabled;
  layoutStage();
}
$('#chkAdb').addEventListener('change', (e) => {
  adbEnabled = e.target.checked;
  localStorage.setItem('wallcaster.adb', adbEnabled ? 'on' : 'off');
  applyAdbEnabled();
  if (adbEnabled) refreshAdbStatus();
});

let adbState = 'disconnected';
let allApps = [];

function setAdbState(st) {
  adbState = st;
  $('#adbDot').className = `dot ${{ device: 'ok', unauthorized: 'warn', offline: 'bad', error: 'bad' }[st] || ''}`;
  $('#adbState').textContent = {
    device: 'Connected', unauthorized: 'Approve on projector…', offline: 'Offline',
    disconnected: 'Not connected', error: 'ADB error',
  }[st] || st;
  document.body.classList.toggle('adb-ok', st === 'device');
  if (st !== 'device') $('#devInfo').replaceChildren();
}

async function adbCall(method, ...args) {
  try { return await api.adb(method, ...args); } catch (e) {
    const m = cleanErr(e);
    toast(m, 'error');
    throw new Error(m);
  }
}

async function refreshAdbStatus() {
  try {
    const s = await api.adb('status');
    $('#adbMissing').hidden = !!s.adbPath;
    const prev = adbState;
    setAdbState(s.serial ? s.state : 'disconnected');
    if (s.state === 'device') $('#adbState').textContent = s.transport === 'usb' ? 'Connected (USB)' : 'Connected (Wi‑Fi)';
    if (s.state === 'device' && prev !== 'device') loadDeviceInfo();
    return s;
  } catch { setAdbState('error'); return null; }
}

async function connectAdb(ip, quiet = false) {
  if (!ip) { toast('Enter the projector IP address first', 'warn'); return; }
  const btn = $('#btnConnect');
  btn.disabled = true; btn.textContent = 'Connecting…';
  try {
    const r = await api.adb('connect', ip);
    localStorage.setItem('wallcaster.ip', ip);
    setAdbState(r.state);
    if (r.state === 'unauthorized') toast('Look at the projector and accept "Allow USB debugging?" (tick Always allow).', 'warn');
    else if (r.state === 'device') { toast(`Connected to ${r.serial}`, 'ok'); loadDeviceInfo(); }
  } catch (e) {
    if (!quiet) toast(`Could not connect: ${cleanErr(e)}. Is ADB/USB debugging on and the projector on the same Wi-Fi?`, 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Connect';
  }
}

async function loadDeviceInfo() {
  try {
    const i = await api.adb('info');
    const rows = [
      ['Model', [i.manufacturer, i.model].filter((v) => v && v !== 'unknown').join(' ') || '—'],
      ['Android', i.android ? `${i.android} (SDK ${i.sdk})` : '—'],
      ['Screen', i.screen || '—'],
      ['State', i.wake || '—'],
    ];
    const box = $('#devInfo');
    box.replaceChildren(...rows.flatMap(([k, v]) => [el('span', { class: 'k' }, k), el('span', {}, v)]));
    if (i.battery) {
      const b = i.battery;
      const col = b.level < 20 ? 'var(--danger)' : b.level < 40 ? 'var(--warn)' : 'var(--ok)';
      box.append(el('span', { class: 'k' }, 'Battery'), el('span', {},
        `${b.level}%${b.charging ? ' · charging' : b.ac || b.usb ? ' · plugged in' : ''}`,
        el('div', { class: 'battery' }, el('div', { style: `width:${b.level}%;background:${col}` }))));
    }
  } catch { /* status poll will reflect problems */ }
}

$('#btnConnect').addEventListener('click', () => connectAdb($('#ipInput').value.trim()));
$('#ipInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') connectAdb($('#ipInput').value.trim()); });
$('#btnDisconnect').addEventListener('click', async () => { await adbCall('disconnect').catch(() => {}); setAdbState('disconnected'); });

$('#btnScan').addEventListener('click', async () => {
  const btn = $('#btnScan');
  btn.disabled = true; btn.textContent = 'Scanning…';
  const box = $('#scanResults');
  box.replaceChildren();
  try {
    const found = await api.adb('scan');
    if (!found.length) toast('No devices with ADB enabled found on your network. Check that USB/network debugging is on.', 'warn');
    else toast(`Found ${found.length} device(s) with ADB open. Click one to connect.`, 'ok');
    box.replaceChildren(...found.map((ip) => el('button', { onclick: () => { $('#ipInput').value = ip; connectAdb(ip); } }, ip)));
  } catch (e) { toast(`Scan failed: ${cleanErr(e)}`, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Find on network'; }
});

$('#btnGetAdb').addEventListener('click', async () => {
  const btn = $('#btnGetAdb');
  btn.disabled = true; btn.textContent = 'Downloading…';
  try {
    await adbCall('download');
    toast('ADB installed', 'ok');
    await refreshAdbStatus();
  } catch { /* toast shown */ } finally { btn.disabled = false; btn.textContent = 'Download ADB'; }
});

$('#btnUsbTcpip').addEventListener('click', async () => {
  try {
    const out = await adbCall('usbTcpip');
    toast(`${out}. Now unplug USB and connect over Wi-Fi.`, 'ok');
  } catch { /* toast shown */ }
});

// ============================================================ standalone show
// Renders the mapping off-screen (no guides), records it with MediaRecorder, then saves
// it and optionally copies it to the projector over ADB and opens it in the video player.
const rec = { busy: false, cancel: false, local: null, remote: null };
function pickRecordingType() {
  // VP8 WebM: Electron has no H.264 encoder (MP4 "records" empty files), and VP8 decodes
  // on every Android version from 2.3 up, including on low-power projectors.
  const types = ['video/webm;codecs=vp8', 'video/webm'];
  const mime = types.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error('This computer cannot record video');
  return { mime, ext: 'webm' };
}
// MediaRecorder writes WebM without a duration, so players can't seek or repeat it.
// Insert a Duration element into the Segment's Info block (Chrome writes the Segment
// with an unknown size and no index, so nothing else needs to change).
function addWebmDuration(buf, ms) {
  const b = new Uint8Array(buf);
  const vlen = (x) => { for (let n = 1; n <= 8; n++) if (x & (0x80 >> (n - 1))) return n; return 0; };
  const readSize = (i) => { const n = vlen(b[i]); let v = b[i] & (0xff >> n); for (let k = 1; k < n; k++) v = v * 256 + b[i + k]; return { n, v }; };
  const limit = Math.min(b.length - 4, 8192);
  for (let i = 0; i < limit; i++) {
    if (b[i] !== 0x15 || b[i + 1] !== 0x49 || b[i + 2] !== 0xA9 || b[i + 3] !== 0x66) continue; // Info
    const sz = readSize(i + 4);
    const bodyStart = i + 4 + sz.n, bodyEnd = bodyStart + sz.v;
    if (!sz.n || bodyEnd > b.length) return buf;
    const body = b.subarray(bodyStart, bodyEnd);
    for (let k = 0; k + 1 < body.length; k++) if (body[k] === 0x44 && body[k + 1] === 0x89) return buf; // already has one
    const dur = new Uint8Array(11);
    dur.set([0x44, 0x89, 0x88]); // Duration, 8-byte float (in TimecodeScale units, ms by default)
    new DataView(dur.buffer).setFloat64(3, ms);
    const newLen = body.length + dur.length;
    const size = new Uint8Array(8); size[0] = 0x01; // 8-byte size vint
    let v = newLen; for (let k = 7; k >= 1; k--) { size[k] = v & 0xff; v = Math.floor(v / 256); }
    const out = new Uint8Array(b.length + dur.length + 8 - sz.n);
    let o = 0;
    out.set(b.subarray(0, i + 4), o); o += i + 4;
    out.set(size, o); o += 8;
    out.set(body, o); o += body.length;
    out.set(dur, o); o += dur.length;
    out.set(b.subarray(bodyEnd), o);
    return out.buffer;
  }
  return buf;
}
function recordShow(seconds, w, h, onProgress) {
  return new Promise((resolve, reject) => {
    const { mime, ext } = pickRecordingType();
    const glc = document.createElement('canvas'), ovl = document.createElement('canvas');
    const r = new Renderer(glc, ovl, 'output');
    r.fixedSize = [w, h];
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const octx = out.getContext('2d');
    const stream = out.captureStream(30);
    const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(Math.min(12e6, Math.max(1.5e6, w * h * 30 * 0.12))) });
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const cleanup = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      const lose = r.gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    };
    mr.onstop = () => {
      cleanup();
      if (rec.cancel) reject(new Error('cancelled'));
      else resolve({ blob: new Blob(chunks, { type: mime }), ext, ms: performance.now() - start });
    };
    mr.onerror = (e) => { cleanup(); reject(e.error || new Error('Recording failed')); };
    const start = performance.now();
    const tick = (now) => {
      if (mr.state !== 'recording') return;
      // the live project, without guides, blackout or full-frame tests
      r.state = { ...state, showGuides: false, blackout: false, globalPattern: null };
      r.sel = {};
      r.frame(now);
      octx.drawImage(glc, 0, 0);
      octx.drawImage(ovl, 0, 0); // masks
      const done = (now - start) / 1000 / seconds;
      onProgress(Math.min(1, done));
      if (done >= 1 || rec.cancel) { mr.stop(); return; }
      requestAnimationFrame(tick);
    };
    mr.start(1000);
    requestAnimationFrame(tick);
  });
}
function setRecUi(busy, msg) {
  rec.busy = busy;
  $('#btnRecSend').disabled = busy; $('#btnRecSave').disabled = busy;
  $('#btnRecCancel').hidden = !busy;
  $('#recProg').hidden = !busy;
  if (msg != null) $('#recMsg').textContent = msg;
  $('#btnRecPlay').disabled = busy || !rec.remote;
  $('#btnRecExport').disabled = busy || !rec.local;
}
const fmtTime = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)}s`);
async function runStandalone(send) {
  if (rec.busy) return;
  if (!state.layers.some((L) => L.kind === 'quad' && L.visible)) { toast('Add a surface with some content first', 'warn'); return; }
  if (send && adbState !== 'device') { toast('Connect to the projector first (Projector panel above)', 'warn'); return; }
  const seconds = Number($('#recLen').value) || 60;
  const [w, h] = $('#recSize').value.split('x').map(Number);
  const estMB = Math.min(12e6, Math.max(1.5e6, w * h * 30 * 0.12)) * seconds / 8 / 1048576;
  if (estMB > 900) { toast(`That would be about ${Math.round(estMB)} MB. Choose a shorter length or a smaller size.`, 'warn'); return; }
  rec.cancel = false;
  setRecUi(true, `Recording… keep this window open (${fmtTime(seconds)})`);
  try {
    const { blob, ext, ms } = await recordShow(seconds, w, h, (f) => {
      $('#recProg').value = f;
      $('#recMsg').textContent = `Recording… keep this window open (${fmtTime(seconds * (1 - f))} left)`;
    });
    $('#recMsg').textContent = 'Saving…';
    const saved = await api.saveRecording(addWebmDuration(await blob.arrayBuffer(), ms), ext);
    rec.local = saved.path;
    const mb = (saved.size / 1048576).toFixed(1);
    if (!send) {
      setRecUi(false, `Recorded ${fmtTime(seconds)} (${mb} MB).`);
      const p = await api.exportRecording(saved.path);
      if (p) toast(`Saved ${p.split(/[\\/]/).pop()}`, 'ok');
      return;
    }
    $('#recProg').removeAttribute('value'); // indeterminate while copying
    $('#recMsg').textContent = `Copying ${mb} MB to the projector…`;
    rec.remote = await api.pushRecording(saved.path);
    $('#recMsg').textContent = 'Starting playback…';
    await api.playRecording(rec.remote);
    setRecUi(false, `Playing on the projector. It's saved there as Movies/WallCaster/${rec.remote.split('/').pop()}. Turn on repeat in the player to loop it.`);
    toast('Show sent to the projector', 'ok');
  } catch (e) {
    if (e.message === 'cancelled') setRecUi(false, 'Cancelled.');
    else { setRecUi(false, ''); toast(cleanErr(e), 'error'); }
  } finally {
    $('#recProg').value = 0;
    if (rec.busy) setRecUi(false);
  }
}
$('#btnRecSend').addEventListener('click', () => runStandalone(true));
$('#btnRecSave').addEventListener('click', () => runStandalone(false));
$('#btnRecCancel').addEventListener('click', () => { rec.cancel = true; });
$('#btnRecPlay').addEventListener('click', async () => {
  if (!rec.remote) return;
  try { await api.playRecording(rec.remote); toast('Playing on the projector', 'ok'); } catch (e) { toast(cleanErr(e), 'error'); }
});
$('#btnRecExport').addEventListener('click', async () => {
  if (!rec.local) return;
  try { const p = await api.exportRecording(rec.local); if (p) toast(`Saved ${p.split(/[\\/]/).pop()}`, 'ok'); } catch (e) { toast(cleanErr(e), 'error'); }
});

document.querySelectorAll('[data-key]').forEach((b) => b.addEventListener('click', async () => {
  b.classList.add('flash');
  try { await adbCall('key', b.dataset.key); } catch { /* toast shown */ }
  b.classList.remove('flash');
}));

$('#btnText').addEventListener('click', async () => {
  const t = $('#textInput').value;
  if (!t) return;
  try { await adbCall('text', t); $('#textInput').value = ''; } catch { /* toast shown */ }
});

function renderApps() {
  const f = $('#appFilter').value.trim().toLowerCase();
  const list = allApps.filter((p) => !f || p.toLowerCase().includes(f));
  $('#appSel').replaceChildren(...list.slice(0, 500).map((p) => el('option', { value: p }, p)));
}
$('#btnLoadApps').addEventListener('click', async () => {
  try { allApps = await adbCall('packages'); renderApps(); toast(`${allApps.length} packages`, 'ok'); } catch { /* toast shown */ }
});
$('#appFilter').addEventListener('input', renderApps);
$('#btnLaunch').addEventListener('click', async () => {
  const p = $('#appSel').value;
  if (!p) return;
  try { await adbCall('launch', p); toast(`Launched ${p}`, 'ok'); } catch { /* toast shown */ }
});

$('#btnSnap').addEventListener('click', async () => {
  const btn = $('#btnSnap');
  btn.disabled = true;
  try { const img = $('#snapImg'); img.src = await adbCall('screencap'); img.hidden = false; } catch { /* toast shown */ }
  btn.disabled = false;
});

async function runShell() {
  const cmd = $('#shellInput').value.trim();
  if (!cmd) return;
  const out = $('#shellOut');
  out.hidden = false;
  out.textContent = `$ ${cmd}\n…`;
  try { out.textContent = `$ ${cmd}\n${await api.adb('shell', cmd) || '(no output)'}`; } catch (e) { out.textContent = `$ ${cmd}\n${cleanErr(e)}`; }
}
$('#btnShell').addEventListener('click', runShell);
$('#shellInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') runShell(); });

// ============================================================ startup
(async function init() {
  // restore autosave
  try {
    const saved = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || 'null');
    if (saved && saved.state) {
      loadState(saved.state);
      projectPath = saved.projectPath || null;
      dirty = !!saved.dirty;
    }
  } catch { /* ignore */ }
  if (!state.layers.length) state.layers.push(makeSurface());

  afterLoad();
  updateTitle();
  setOutputOpen(false);
  requestAnimationFrame(loop);

  api.onOutputStatus((s) => setOutputOpen(s.open));
  api.onDisplaysChanged(renderDisplays);
  renderDisplays(await api.listDisplays());

  // auto-open output on the projector if a second display is present
  const ext = displays.find((d) => !d.primary);
  if (ext) {
    const r = await api.openOutput(ext.id);
    setOutputOpen(r.open);
    schedulePush();
  }

  // projector control (optional)
  applyAdbEnabled();
  const ip = localStorage.getItem('wallcaster.ip');
  if (ip) $('#ipInput').value = ip;
  if (adbEnabled) {
    const s = await refreshAdbStatus();
    if (ip && s && s.adbPath && s.state !== 'device') connectAdb(ip, true);
  }
  setInterval(() => { if (adbEnabled) refreshAdbStatus(); }, 4000);
  setInterval(() => { if (adbEnabled && adbState === 'device') loadDeviceInfo(); }, 30000);
})();

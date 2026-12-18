'use strict';
// Shared drawing helpers for theme files (loaded after patterns.js, before the themes).
(function () {
  const M = window.Mapper;
  const { hash, TAU } = M.util;

  // Static layers drawn once per size/key and reused every frame.
  const cache = new Map();
  function cached(key, w, h, draw) {
    const k = `${key}|${w}x${h}`;
    let c = cache.get(k);
    if (!c) {
      c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      cache.set(k, c);
      if (cache.size > 64) cache.delete(cache.keys().next().value);
    }
    return c;
  }

  const scratches = new Map();
  function scratch(name, w, h) {
    let s = scratches.get(name);
    if (!s) { const c = document.createElement('canvas'); s = { canvas: c, ctx: c.getContext('2d') }; scratches.set(name, s); }
    if (s.canvas.width !== w || s.canvas.height !== h) { s.canvas.width = w; s.canvas.height = h; } else s.ctx.clearRect(0, 0, w, h);
    return s;
  }

  // Soft glow sprite per colour (#rrggbb).
  const glows = new Map();
  function glowSprite(color, core = '#ffffff') {
    const key = color + core;
    let c = glows.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, core);
    gr.addColorStop(0.15, color);
    gr.addColorStop(0.4, `${color}55`);
    gr.addColorStop(1, `${color}00`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glows.set(key, c);
    return c;
  }
  // Draw a glowing dot. Use ctx.globalCompositeOperation = 'lighter' around batches.
  function glow(ctx, x, y, r, color, a = 1, core) {
    if (a <= 0.01 || r <= 0) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(glowSprite(color, core), x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.globalAlpha = 1;
  }

  function star(g, cx, cy, R, r, n) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + i * Math.PI / n;
      const rad = i % 2 ? r : R;
      g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    g.closePath();
  }

  // Smooth 1-D value noise in [0,1].
  function noise(x) {
    const i = Math.floor(x), f = x - i;
    const u = f * f * (3 - 2 * f);
    return hash(i) * (1 - u) + hash(i + 1) * u;
  }

  const fract = (x) => x - Math.floor(x);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

  function heart(g, cx, cy, s) {
    g.beginPath();
    g.moveTo(cx, cy + s * 0.35);
    g.bezierCurveTo(cx - s * 0.05, cy + s * 0.3, cx - s * 0.5, cy + s * 0.05, cx - s * 0.5, cy - s * 0.18);
    g.bezierCurveTo(cx - s * 0.5, cy - s * 0.45, cx - s * 0.12, cy - s * 0.52, cx, cy - s * 0.28);
    g.bezierCurveTo(cx + s * 0.12, cy - s * 0.52, cx + s * 0.5, cy - s * 0.45, cx + s * 0.5, cy - s * 0.18);
    g.bezierCurveTo(cx + s * 0.5, cy + s * 0.05, cx + s * 0.05, cy + s * 0.3, cx, cy + s * 0.35);
    g.closePath();
  }

  // Hue (degrees) → #rrggbb, quantized to 10° so glow sprites stay cached.
  function hueHex(hue, s = 1, l = 0.6) {
    const hh = ((Math.round(hue / 10) * 10) % 360 + 360) % 360;
    const f = (n) => {
      const k = (n + hh / 30) % 12;
      const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(c * 255).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  }

  // Shared "Background" parameter: see-through lets a surface sit over a full-wall scene.
  const BG_PARAM = { key: 'bg', label: 'Background', type: 'select', default: 'black', options: [['black', 'Black'], ['clear', 'See-through (over another scene)']] };
  const background = (ctx, w, h, p) => { if (p.bg !== 'clear') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); } };

  // Vertical fade sprites (transparent → colour) stretched with drawImage: far cheaper than
  // creating a gradient per streak/column every frame.
  const fades = new Map();
  function fadeSprite(color, mid = 1) {
    let c = fades.get(color + mid);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 1; c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, `${color}00`); gr.addColorStop(mid, color);
    if (mid < 1) gr.addColorStop(1, `${color}00`);
    g.fillStyle = gr; g.fillRect(0, 0, 1, 64);
    fades.set(color + mid, c);
    return c;
  }

  // Fonts installed on every Windows 10/11 PC (the output window runs on the same PC).
  const FONTS = {
    sans: '"Segoe UI", Arial, sans-serif', bold: 'Impact, "Arial Black", sans-serif', serif: 'Georgia, "Times New Roman", serif',
    script: '"Segoe Script", "Brush Script MT", cursive', hand: '"Ink Free", "Segoe Print", cursive',
    mono: 'Consolas, "Courier New", monospace', fun: '"Comic Sans MS", "Segoe Print", cursive',
  };
  const FONT_OPTIONS = [['sans', 'Clean (Segoe UI)'], ['bold', 'Bold poster (Impact)'], ['serif', 'Classic serif (Georgia)'],
    ['script', 'Script'], ['hand', 'Handwritten'], ['mono', 'Typewriter / code'], ['fun', 'Playful (Comic Sans)']];
  const fontParam = (def = 'sans') => ({ key: 'font', label: 'Font', type: 'select', default: def, options: FONT_OPTIONS });
  const font = (key, px, weight = '') => `${weight} ${Math.round(px)}px ${FONTS[key] || FONTS.sans}`.trim();

  // Persistent per-surface state for scenes that simulate (games). Keyed by scene + surface index.
  const sims = new Map();
  function sim(key, w, h, init) {
    let s = sims.get(key);
    if (!s || s.w !== w || s.h !== h) { s = { w, h, ...init(w, h) }; sims.set(key, s); if (sims.size > 64) sims.delete(sims.keys().next().value); }
    return s;
  }
  // Step a simulation at a fixed rate from real time; returns nothing, calls step(dt) as needed.
  function advance(s, t, dt, step) {
    if (s.last == null || t < s.last || t - s.last > 1) s.last = t - dt;
    let n = 0;
    while (s.last + dt <= t && n++ < 8) { step(dt); s.last += dt; }
  }

  // Crisp pixel-art text: rendered tiny, alpha thresholded, then scaled up without smoothing.
  const pixCache = new Map();
  function pixelText(ctx, text, x, y, px, color, align = 'center') {
    text = String(text);
    const key = text + '|' + color;
    let c = pixCache.get(key);
    if (!c) {
      c = document.createElement('canvas');
      const g0 = c.getContext('2d');
      g0.font = 'bold 10px Consolas, monospace';
      c.width = Math.max(1, Math.ceil(g0.measureText(text).width) + 2); c.height = 12;
      const g = c.getContext('2d');
      g.font = 'bold 10px Consolas, monospace'; g.textBaseline = 'middle'; g.fillStyle = color;
      g.fillText(text, 1, 6.5);
      const d = g.getImageData(0, 0, c.width, c.height);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0;
      g.putImageData(d, 0, 0);
      pixCache.set(key, c);
      if (pixCache.size > 200) pixCache.delete(pixCache.keys().next().value);
    }
    const dw = c.width * px, dh = c.height * px;
    const dx = align === 'center' ? x - dw / 2 : align === 'right' ? x - dw : x;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, Math.round(dx), Math.round(y - dh / 2), dw, dh); ctx.restore();
  }
  // Retro CRT look: scanlines plus a soft vignette.
  const CRT_PARAM = { key: 'crt', label: 'CRT scanlines', type: 'select', default: 'on', options: [['on', 'On'], ['off', 'Off']] };
  function crt(ctx, w, h, p) {
    if (p.crt === 'off') return;
    ctx.drawImage(cached('crt', w, h, (g) => {
      const step = Math.max(3, Math.round(h / 180));
      g.fillStyle = 'rgba(0,0,0,0.28)';
      for (let y = 0; y < h; y += step) g.fillRect(0, y, w, Math.ceil(step / 2));
      const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = v; g.fillRect(0, 0, w, h);
    }), 0, 0);
  }

  M.fx = { FONTS, FONT_OPTIONS, fontParam, font, sim, advance, pixelText, CRT_PARAM, crt, BG_PARAM, background, fadeSprite, hueHex, cached, scratch, glowSprite, glow, star, noise, fract, clamp01, ease, heart, hash, TAU };
})();

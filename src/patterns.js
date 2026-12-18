'use strict';
// Content library: test patterns, solids and demo effects.
// Each entry draws into a 2D canvas: draw(ctx, w, h, timeSeconds, info)
// info = { label, color, index }. Themed displays will be added here later.
(function () {
  const CORNER_COLORS = ['#ff4d4d', '#3ddc84', '#4d8dff', '#ffd24d'];
  const CONTENT = {};
  const CONTENT_LIST = [];

  // opts.params: [{ key, label, type: 'select'|'text'|'number', options?, min?, max?, step?, default }]
  function def(id, name, group, draw, animated = false, opts = {}) {
    const d = { id, name, group, draw, animated, params: opts.params || [] };
    CONTENT[id] = d;
    CONTENT_LIST.push(d);
  }

  // Defaults for a content entry, overridden by any saved values.
  function resolveParams(d, given) {
    const out = {};
    for (const p of (d && d.params) || []) out[p.key] = p.default;
    return Object.assign(out, given || {});
  }

  // Deterministic pseudo-random in [0,1), so animations are stateless and repeatable.
  const hash = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

  const font = (px, weight = 600) => `${weight} ${Math.max(6, Math.round(px))}px "Segoe UI", system-ui, sans-serif`;
  const TAU = Math.PI * 2;

  function bg(ctx, w, h, c) { ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); }

  function label(ctx, text, x, y, px, color = '#fff', align = 'center') {
    ctx.font = font(px);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function fitLabel(ctx, text, x, y, px, maxW, color) {
    ctx.font = font(px);
    const tw = ctx.measureText(text).width;
    if (tw > maxW) px *= maxW / tw;
    label(ctx, text, x, y, px, color);
  }

  // Grid lines placed symmetrically around the centre.
  function centeredLines(ctx, w, h, step) {
    ctx.beginPath();
    for (let x = (w / 2) % step; x <= w + 0.01; x += step) {
      const px = Math.round(x) + 0.5; ctx.moveTo(px, 0); ctx.lineTo(px, h);
    }
    for (let y = (h / 2) % step; y <= h + 0.01; y += step) {
      const py = Math.round(y) + 0.5; ctx.moveTo(0, py); ctx.lineTo(w, py);
    }
    ctx.stroke();
  }

  // Coloured numbered triangles in each corner — same colours as the editor handles.
  function cornerBadges(ctx, w, h, size) {
    [[0, 0], [w, 0], [w, h], [0, h]].forEach(([x, y], i) => {
      const sx = x === 0 ? 1 : -1;
      const sy = y === 0 ? 1 : -1;
      ctx.fillStyle = CORNER_COLORS[i];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + sx * size * 1.6, y);
      ctx.lineTo(x, y + sy * size * 1.6);
      ctx.closePath();
      ctx.fill();
      label(ctx, String(i + 1), x + sx * size * 0.45, y + sy * size * 0.45, size * 0.6, '#000');
    });
  }

  // ---------------------------------------------------------------- test patterns
  def('grid', 'Alignment grid', 'Test patterns', (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, '#05070a');
    const step = m / 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1;
    centeredLines(ctx, w, h, step / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, m / 400);
    centeredLines(ctx, w, h, step);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke();

    ctx.strokeStyle = info.color; ctx.lineWidth = Math.max(2, m / 180);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, m * 0.42, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, m * 0.06, 0, TAU); ctx.stroke();

    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, m / 250);
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2 - m * 0.1); ctx.lineTo(w / 2, h / 2 + m * 0.1);
    ctx.moveTo(w / 2 - m * 0.1, h / 2); ctx.lineTo(w / 2 + m * 0.1, h / 2);
    ctx.stroke();

    const bw = Math.max(3, m / 90);
    ctx.strokeStyle = info.color; ctx.lineWidth = bw;
    ctx.strokeRect(bw / 2, bw / 2, w - bw, h - bw);

    // arrows pointing at the middle of each edge
    ctx.fillStyle = '#fff';
    const a = m * 0.035;
    [[w / 2, bw, 0, 1], [w - bw, h / 2, -1, 0], [w / 2, h - bw, 0, -1], [bw, h / 2, 1, 0]].forEach(([x, y, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * a * 1.5 - dy * a, y + dy * a * 1.5 - dx * a);
      ctx.lineTo(x + dx * a * 1.5 + dy * a, y + dy * a * 1.5 + dx * a);
      ctx.closePath(); ctx.fill();
    });

    cornerBadges(ctx, w, h, m * 0.09);
    fitLabel(ctx, info.label, w / 2, h / 2 - m * 0.22, m * 0.09, m * 0.7, '#fff');
    label(ctx, `${w}×${h}`, w / 2, h / 2 + m * 0.22, m * 0.045, 'rgba(255,255,255,0.7)');
  });

  def('outline', 'Edge outline', 'Test patterns', (ctx, w, h) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, '#000');
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 1; k < 3; k++) {
      const x = Math.round(w * k / 3) + 0.5, y = Math.round(h * k / 3) + 0.5;
      ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.moveTo(0, y); ctx.lineTo(w, y);
    }
    ctx.stroke();
    const lw = Math.max(2, m / 200);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = lw;
    ctx.strokeRect(lw / 2, lw / 2, w - lw, h - lw);
    cornerBadges(ctx, w, h, m * 0.05);
  });

  def('corners', 'Corner IDs', 'Test patterns', (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, '#111');
    cornerBadges(ctx, w, h, m * 0.2);
    fitLabel(ctx, info.label, w / 2, h / 2 - m * 0.07, m * 0.1, w * 0.6, '#fff');
    label(ctx, '1 ↖   2 ↗   3 ↘   4 ↙', w / 2, h / 2 + m * 0.08, m * 0.055, 'rgba(255,255,255,0.75)');
  });

  def('name', 'Name card', 'Test patterns', (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, info.color);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, h * 0.33, w, h * 0.34);
    fitLabel(ctx, info.label, w / 2, h / 2, m * 0.22, w * 0.9, '#fff');
  });

  def('checker', 'Checkerboard', 'Test patterns', (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    const s = m / 8;
    bg(ctx, w, h, '#000');
    ctx.fillStyle = '#fff';
    const cols = Math.ceil(w / 2 / s), rows = Math.ceil(h / 2 / s);
    for (let i = -cols; i < cols; i++) {
      for (let j = -rows; j < rows; j++) {
        if (((i + j) % 2 + 2) % 2) continue;
        const x1 = Math.round(w / 2 + i * s), x2 = Math.round(w / 2 + (i + 1) * s);
        const y1 = Math.round(h / 2 + j * s), y2 = Math.round(h / 2 + (j + 1) * s);
        ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      }
    }
    ctx.fillStyle = info.color;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, s * 0.25, 0, TAU); ctx.fill();
  });

  def('circles', 'Circle grid', 'Test patterns', (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, '#000');
    const cell = m / 4;
    const cols = Math.max(1, Math.floor(w / cell)), rows = Math.max(1, Math.floor(h / cell));
    const ox = (w - cols * cell) / 2, oy = (h - rows * cell) / 2;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, m / 300);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        ctx.beginPath(); ctx.arc(ox + (i + 0.5) * cell, oy + (j + 0.5) * cell, cell * 0.42, 0, TAU); ctx.stroke();
      }
    }
    ctx.strokeStyle = info.color; ctx.lineWidth = Math.max(2, m / 150);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, m * 0.48, 0, TAU); ctx.stroke();
  });

  def('bars', 'Color bars', 'Test patterns', (ctx, w, h) => {
    const top = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
    const mid = ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'];
    const bw = w / 7;
    const h1 = Math.round(h * 0.67), h2 = Math.round(h * 0.75);
    top.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(Math.round(i * bw), 0, Math.ceil(bw) + 1, h1); });
    mid.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(Math.round(i * bw), h1, Math.ceil(bw) + 1, h2 - h1); });
    const bottom = [['#00214c', 1.25], ['#ffffff', 1.25], ['#32006a', 1.25], ['#131313', 1.25],
      ['#090909', 1 / 3], ['#131313', 1 / 3], ['#1d1d1d', 1 / 3], ['#131313', 1]];
    let x = 0;
    for (const [c, u] of bottom) {
      ctx.fillStyle = c; ctx.fillRect(Math.round(x), h2, Math.ceil(u * bw) + 1, h - h2); x += u * bw;
    }
  });

  def('ramp', 'Gray & RGB ramps', 'Test patterns', (ctx, w, h) => {
    bg(ctx, w, h, '#000');
    const band = h / 5;
    const n = 11;
    for (let i = 0; i < n; i++) {
      const v = Math.round(i / (n - 1) * 255);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.round(i * w / n), 0, Math.ceil(w / n) + 1, Math.ceil(band));
      label(ctx, `${i * 10}%`, (i + 0.5) * w / n, band / 2, Math.min(band * 0.3, w / n * 0.3), i > 5 ? '#000' : '#fff');
    }
    [['#000', '#fff'], ['#000', '#f00'], ['#000', '#0f0'], ['#000', '#00f']].forEach(([a, b], k) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, a); g.addColorStop(1, b);
      ctx.fillStyle = g;
      ctx.fillRect(0, Math.round(band * (k + 1)), w, Math.ceil(band) + 1);
    });
  });

  def('focus', 'Focus star', 'Test patterns', (ctx, w, h) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, '#fff');
    const cx = w / 2, cy = h / 2, R = m * 0.34, N = 48;
    ctx.fillStyle = '#000';
    for (let i = 0; i < N; i += 2) {
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, i / N * TAU, (i + 1) / N * TAU);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    // 1-pixel line patches in the corners
    const p = Math.round(m * 0.16), mg = Math.round(m * 0.04);
    [[mg, mg], [w - mg - p, mg], [w - mg - p, h - mg - p], [mg, h - mg - p]].forEach(([x, y], k) => {
      x = Math.round(x); y = Math.round(y);
      for (let i = 0; i < p; i += 2) {
        if (k % 2 === 0) ctx.fillRect(x + i, y, 1, p); else ctx.fillRect(x, y + i, p, 1);
      }
    });
    if (w / h > 1.3) {
      const sizes = [0.06, 0.045, 0.034, 0.025, 0.018, 0.013];
      let y = h * 0.3;
      for (const s of sizes) {
        label(ctx, 'Focus Aa 0123', mg, y, m * s, '#000', 'left');
        label(ctx, 'Focus Aa 0123', w - mg, y, m * s, '#000', 'right');
        y += m * s * 1.6 + m * 0.02;
      }
    }
  });

  def('sweep', 'Moving sweep', 'Test patterns', (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    bg(ctx, w, h, '#000');
    const x = ((t / 4) % 1) * w, y = ((t / 3) % 1) * h;
    ctx.fillStyle = info.color; ctx.fillRect(x - m * 0.02, 0, m * 0.04, h);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, y - m * 0.01, w, m * 0.02);
    label(ctx, `${t.toFixed(1)}s`, w / 2, h / 2, m * 0.12, 'rgba(255,255,255,0.85)');
  }, true);

  // ---------------------------------------------------------------- solids
  const solids = [['white', 'White', '#ffffff'], ['gray', '50% gray', '#808080'], ['red', 'Red', '#ff0000'],
    ['green', 'Green', '#00ff00'], ['blue', 'Blue', '#0000ff'], ['black', 'Black', '#000000']];
  for (const [id, name, c] of solids) def(`solid-${id}`, name, 'Solid colors', (ctx, w, h) => bg(ctx, w, h, c));
  def('solid-surface', 'Surface color', 'Solid colors', (ctx, w, h, t, info) => bg(ctx, w, h, info.color));

  // ---------------------------------------------------------------- demo effects
  const pw = 160, ph = 90;
  const pBuf = document.createElement('canvas');
  pBuf.width = pw; pBuf.height = ph;
  const pCtx = pBuf.getContext('2d');
  const pImg = pCtx.createImageData(pw, ph);
  def('plasma', 'Plasma', 'Effects (demo)', (ctx, w, h, t) => {
    const d = pImg.data;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const u = x / pw * 8, v = y / ph * 4.5;
        const val = Math.sin(u + t) + Math.sin((v + t) * 0.8) + Math.sin((u + v + t * 1.3) * 0.6)
          + Math.sin(Math.hypot(u - 4 + Math.sin(t * 0.5) * 3, v - 2.25) * 1.5 - t);
        const k = (y * pw + x) * 4;
        d[k] = 128 + 127 * Math.sin(val * Math.PI);
        d[k + 1] = 128 + 127 * Math.sin(val * Math.PI + 2.1);
        d[k + 2] = 128 + 127 * Math.sin(val * Math.PI + 4.2);
        d[k + 3] = 255;
      }
    }
    pCtx.putImageData(pImg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(pBuf, 0, 0, w, h);
  }, true);

  def('rainbow', 'Rainbow scroll', 'Effects (demo)', (ctx, w, h, t) => {
    const n = 12;
    const span = (w + h) / n;
    const off = (t * span * 0.5) % (span * 12);
    ctx.save();
    for (let i = -14; i < n + 14; i++) {
      ctx.fillStyle = `hsl(${(i * 30) % 360},90%,55%)`;
      const x = i * span + off - h;
      ctx.beginPath();
      ctx.moveTo(x, h); ctx.lineTo(x + span + 1, h); ctx.lineTo(x + span + h + 1, 0); ctx.lineTo(x + h, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }, true);

  def('pulse', 'Color pulse', 'Effects (demo)', (ctx, w, h, t, info) => {
    bg(ctx, w, h, '#000');
    ctx.globalAlpha = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * 2.5 + info.index));
    bg(ctx, w, h, info.color);
    ctx.globalAlpha = 1;
  }, true);

  window.Mapper = Object.assign(window.Mapper || {}, {
    CONTENT, CONTENT_LIST, CORNER_COLORS, def,
    util: { font, bg, label, fitLabel, hash, resolveParams, TAU },
  });
})();

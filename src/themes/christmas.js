'use strict';
// Christmas theme for indoor projection onto a wall and presents/boxes.
// Bold, saturated colours on black: black gives off no light, so the edges of the
// projected frame and of each surface stay invisible on the wall.
//
// Suggested use:
//   whole projector frame  → Snowfall (black background) as a base layer
//   strip along the top    → Garland, Twinkling lights (Top row / Swags), Icicle lights
//   rectangle on the wall  → Window view (a fake window onto a snowy night)
//   on the wall            → Christmas tree, Greeting banner (both can have a transparent
//                            background so the snowfall shows through), Santa's sleigh
//   present / box faces    → Gift wrap (bow on the top face), Candy cane stripes, lights
//   any surface            → Christmas show (auto-cycles a playlist with crossfades)
(function () {
  const M = window.Mapper;
  const { def, util } = M;
  const { hash, TAU, resolveParams } = util;
  const G = 'Christmas';

  // ------------------------------------------------------------------ shared helpers
  const PALETTES = {
    multi: ['#ff2a2a', '#ffc300', '#22d34a', '#1e7bff', '#ff7a00', '#c040ff'],
    warm: ['#ffd9a0', '#ffcf87', '#ffe2b5'],
    redgreen: ['#ff2a2a', '#22d34a'],
    bluewhite: ['#3d8bff', '#e8f3ff', '#7fb6ff'],
  };

  const P = {
    sky: { key: 'sky', label: 'Background', type: 'select', default: 'black', options: [['black', 'Black (no light)'], ['night', 'Night blue'], ['clear', 'Transparent (show layers below)']] },
    mode: { key: 'mode', label: 'Lights', type: 'select', default: 'twinkle', options: [['twinkle', 'Twinkle'], ['chase', 'Chase'], ['fade', 'Breathe'], ['steady', 'Steady']] },
    colors: { key: 'colors', label: 'Colors', type: 'select', default: 'multi', options: [['multi', 'Multicolor'], ['warm', 'Warm white'], ['redgreen', 'Red & green'], ['bluewhite', 'Blue & white']] },
    onoff: (key, label, dflt = 'on') => ({ key, label, type: 'select', default: dflt, options: [['on', 'On'], ['off', 'Off']] }),
  };

  // Offscreen canvases for static layers (re-drawn only when size/params change).
  const cache = new Map();
  function cached(key, w, h, draw) {
    const k = `${key}|${w}x${h}`;
    let c = cache.get(k);
    if (!c) {
      c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      cache.set(k, c);
      if (cache.size > 48) cache.delete(cache.keys().next().value);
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

  // Soft glowing bulb sprite per colour.
  const glowCache = new Map();
  function glowSprite(color) {
    let c = glowCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.12, color);
    gr.addColorStop(0.35, `${color}55`);
    gr.addColorStop(1, `${color}00`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
    return c;
  }
  function bulb(ctx, x, y, r, color, a) {
    if (a <= 0.01) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(glowSprite(color), x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.globalAlpha = 1;
  }
  function lightLevel(mode, i, t) {
    switch (mode) {
      case 'steady': return 1;
      case 'chase': return (Math.floor(t * 4) + i) % 4 === 0 ? 1 : 0.15;
      case 'fade': return 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * 1.5 + (i % 2) * Math.PI));
      default: {
        const v = 0.5 + 0.5 * Math.sin(t * (1 + hash(i * 1.7) * 3) + hash(i * 9.1) * TAU);
        return 0.2 + 0.8 * v * v;
      }
    }
  }

  function night(ctx, w, h, style) {
    if (style === 'clear') { ctx.clearRect(0, 0, w, h); return; }
    if (style === 'black') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#01030b');
    g.addColorStop(1, '#0a1836');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function flakes(ctx, w, h, t, amount) {
    const m = Math.min(w, h);
    const count = Math.round(amount * Math.max(0.3, Math.sqrt(w * h) / 1024 * 1.3));
    ctx.fillStyle = '#fff';
    for (let i = 0; i < count; i++) {
      const z = 0.25 + 0.75 * hash(i * 3.17 + 1);
      const r = Math.max(0.8, m * 0.007 * z * z + 0.5);
      const speed = m * (0.04 + 0.09 * z) / h;
      const y = ((hash(i * 1.31 + 5) + t * speed) % 1) * (h + 2 * r) - r;
      let x = hash(i * 7.77 + 2) * w + Math.sin(t * (0.4 + hash(i * 2.3)) + i) * m * 0.03 * z;
      x = ((x % w) + w) % w;
      ctx.globalAlpha = 0.35 + 0.65 * z;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function starPath(g, cx, cy, R, r, n) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + i * Math.PI / n;
      const rad = i % 2 ? r : R;
      g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    g.closePath();
  }

  function sparkle(ctx, x, y, s, a) {
    if (a <= 0.02) return;
    ctx.globalAlpha = a;
    starPath(ctx, x, y, s, s * 0.18, 4);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function bow(g, x, y, s, c, cd) {
    g.save();
    g.translate(x, y);
    g.fillStyle = cd;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(d * s * 0.04, 0);
      g.lineTo(d * s * 0.42, s * 0.78);
      g.lineTo(d * s * 0.3, s * 0.7);
      g.lineTo(d * s * 0.2, s * 0.82);
      g.lineTo(-d * s * 0.06, 0);
      g.closePath(); g.fill();
    }
    for (const d of [-1, 1]) {
      const gr = g.createRadialGradient(d * s * 0.3, -s * 0.08, s * 0.04, d * s * 0.3, -s * 0.08, s * 0.45);
      gr.addColorStop(0, c); gr.addColorStop(1, cd);
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(d * s * 0.33, -s * 0.08, s * 0.36, s * 0.2, -d * 0.35, 0, TAU); g.fill();
      g.fillStyle = cd;
      g.beginPath(); g.ellipse(d * s * 0.3, -s * 0.08, s * 0.15, s * 0.06, -d * 0.35, 0, TAU); g.fill();
    }
    g.fillStyle = c;
    g.beginPath(); g.ellipse(0, -s * 0.04, s * 0.12, s * 0.14, 0, 0, TAU); g.fill();
    g.strokeStyle = cd; g.lineWidth = Math.max(1, s * 0.02); g.stroke();
    g.restore();
  }

  function drawCurtains(c, w, h, x0 = 0, y0 = 0) {
    const cw = w * 0.2;
    for (const side of [0, 1]) {
      const sx = x0 + (side ? w - cw : 0);
      const gr = c.createLinearGradient(sx, 0, sx + cw, 0);
      for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, k % 2 ? '#a3101c' : '#5a0008');
      c.fillStyle = gr;
      c.beginPath();
      if (!side) {
        c.moveTo(x0, y0); c.lineTo(x0 + cw, y0);
        c.quadraticCurveTo(x0 + cw * 0.35, y0 + h * 0.55, x0 + cw * 0.55, y0 + h); c.lineTo(x0, y0 + h);
      } else {
        c.moveTo(x0 + w, y0); c.lineTo(x0 + w - cw, y0);
        c.quadraticCurveTo(x0 + w - cw * 0.35, y0 + h * 0.55, x0 + w - cw * 0.55, y0 + h); c.lineTo(x0 + w, y0 + h);
      }
      c.closePath(); c.fill();
    }
  }

  // ------------------------------------------------------------------ Snowfall
  def('xmas-snow', 'Snowfall', G, (ctx, w, h, t, info) => {
    const p = info.params;
    night(ctx, w, h, p.sky);
    flakes(ctx, w, h, t, { light: 120, medium: 260, heavy: 520 }[p.amount] || 260);
    if (p.drift === 'on') {
      const g = ctx.createLinearGradient(0, h * 0.86, 0, h);
      g.addColorStop(0, '#cfe0ff'); g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let i = 0; i <= 48; i++) {
        const x = i / 48 * w;
        ctx.lineTo(x, h * 0.92 - Math.sin(x / w * TAU * 1.5 + 1) * h * 0.025 - Math.sin(x / w * TAU * 3.7) * h * 0.012);
      }
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    }
  }, true, {
    params: [P.sky,
      { key: 'amount', label: 'Snow', type: 'select', default: 'medium', options: [['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']] },
      P.onoff('drift', 'Snow drift')],
  });

  // ------------------------------------------------------------------ Twinkling lights
  def('xmas-lights', 'Twinkling lights', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const pal = PALETTES[p.colors] || PALETTES.multi;
    const s = m * ({ small: 0.05, medium: 0.075, large: 0.11 }[p.size] || 0.075);
    const r = s * 0.22;
    const pts = [], wires = [];

    if (p.layout === 'grid') {
      // spacing follows the surface area so long thin strips don't get thousands of bulbs
      const gs = Math.max(s, Math.sqrt(w * h) * s / m * 0.8, Math.sqrt(w * h / 500));
      for (let y = gs / 2, row = 0; y < h; y += gs, row++) for (let x = row % 2 ? gs : gs / 2; x < w; x += gs) pts.push([x, y]);
    } else if (p.layout === 'top') {
      const n = Math.max(2, Math.round(w / s));
      const path = [];
      for (let q = 0; q < n; q++) { const x = (q + 0.5) * w / n, y = Math.min(h / 2, r * 3) + (q % 2) * r * 0.6; pts.push([x, y]); path.push([x, y]); }
      wires.push(path);
    } else if (p.layout === 'swags') {
      const k = Math.max(1, Math.round(w / (m * 0.6)));
      const sw = w / k;
      const sag = Math.min(h * 0.4, sw * 0.25);
      for (let j = 0; j < k; j++) {
        const n = Math.max(4, Math.round(sw / s * 1.15));
        const path = [];
        for (let q = 0; q <= n; q++) {
          const u = q / n;
          const x = j * sw + u * sw, y = r * 2.5 + Math.sin(u * Math.PI) * sag;
          path.push([x, y]);
          if (q < n || j === k - 1) pts.push([x, y]);
        }
        wires.push(path);
      }
    } else { // edges
      const inset = r * 2.5, W = w - 2 * inset, H = h - 2 * inset, per = 2 * (W + H);
      const n = Math.max(8, Math.round(per / s));
      for (let q = 0; q < n; q++) {
        let d = q / n * per, x, y;
        if (d < W) { x = inset + d; y = inset; }
        else if ((d -= W) < H) { x = inset + W; y = inset + d; }
        else if ((d -= H) < W) { x = inset + W - d; y = inset + H; }
        else { d -= W; x = inset; y = inset + H - d; }
        pts.push([x, y]);
      }
      wires.push([[inset, inset], [inset + W, inset], [inset + W, inset + H], [inset, inset + H], [inset, inset]]);
    }

    ctx.strokeStyle = '#0f2a14';
    ctx.lineWidth = Math.max(1, r * 0.35);
    for (const path of wires) {
      ctx.beginPath();
      path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    pts.forEach(([x, y], i) => bulb(ctx, x, y, r, pal[i % pal.length], lightLevel(p.mode, i, t)));
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'layout', label: 'Layout', type: 'select', default: 'edges', options: [['edges', 'Around the edges'], ['top', 'Top row (eaves)'], ['swags', 'Hanging swags'], ['grid', 'Net / grid']] },
      P.colors, P.mode,
      { key: 'size', label: 'Bulb size', type: 'select', default: 'medium', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] },
    ],
  });

  // ------------------------------------------------------------------ Icicle lights
  def('xmas-icicles', 'Icicle lights', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const sp = Math.max(8, m * 0.11);
    const n = Math.max(3, Math.round(w / sp));
    const capH = m * 0.12;
    const ice = p.style === 'blue' ? ['#e6f4ff', '#6fb8ff'] : ['#ffffff', '#bcd8ff'];
    const icicle = (i) => {
      const x = (i + 0.5) * w / n + (hash(i * 4.1) - 0.5) * sp * 0.3;
      const len = Math.min(h - capH, m * (0.25 + 0.65 * hash(i * 2.1)) + (h - m) * 0.4 * hash(i * 5.3));
      return { x, len, half: sp * (0.18 + 0.1 * hash(i * 6.6)) };
    };
    const base = cached(`icicles|${p.style}`, w, h, (g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const { x, len, half } = icicle(i);
        const gr = g.createLinearGradient(0, capH * 0.6, 0, capH + len);
        gr.addColorStop(0, ice[0]); gr.addColorStop(1, `${ice[1]}00`);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - half, capH * 0.6);
        g.quadraticCurveTo(x - half * 0.3, capH + len * 0.5, x, capH + len);
        g.quadraticCurveTo(x + half * 0.3, capH + len * 0.5, x + half, capH * 0.6);
        g.closePath(); g.fill();
      }
      g.fillStyle = '#f4f8ff';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0);
      for (let i = 0; i <= 64; i++) {
        const x = w - i / 64 * w;
        g.lineTo(x, capH * (0.75 + 0.25 * Math.sin(i * 1.3) * Math.sin(i * 0.37)));
      }
      g.closePath(); g.fill();
    });
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const { x, len } = icicle(i);
      const period = 2.2 + hash(i * 8.8) * 3;
      const ph = ((t / period + hash(i * 3.3)) % 1);
      if (ph < 0.6) {
        const color = p.style === 'multi' ? PALETTES.multi[i % 6] : (p.style === 'blue' ? '#7fb6ff' : '#ffffff');
        bulb(ctx, x, capH + (ph / 0.6) * len * 0.95, Math.max(1.5, sp * 0.1), color, 1 - ph);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [{ key: 'style', label: 'Style', type: 'select', default: 'classic', options: [['classic', 'Classic white'], ['blue', 'Icy blue'], ['multi', 'Multicolor drips']] }],
  });

  // ------------------------------------------------------------------ Candy cane stripes
  def('xmas-candy', 'Candy cane stripes', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    const sw = m * ({ thin: 0.08, medium: 0.14, wide: 0.24 }[p.width] || 0.14);
    const period = sw * 2;
    const off = (t * ({ off: 0, slow: 0.25, fast: 0.8 }[p.speed] ?? 0.25) * m) % period;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 4);
    const R = Math.hypot(w, h) / 2 + period;
    for (let x = -R - period + off; x < R; x += period) {
      ctx.fillStyle = '#d90f1e'; ctx.fillRect(x, -R, sw, R * 2);
      ctx.fillStyle = '#e8303c'; ctx.fillRect(x + sw * 1.42, -R, sw * 0.16, R * 2);
    }
    ctx.restore();
    if (p.shading === 'cylinder') {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(0.35, 'rgba(0,0,0,0)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.25)'); g.addColorStop(0.6, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }, true, {
    params: [
      { key: 'width', label: 'Stripes', type: 'select', default: 'medium', options: [['thin', 'Thin'], ['medium', 'Medium'], ['wide', 'Wide']] },
      { key: 'speed', label: 'Scroll', type: 'select', default: 'slow', options: [['off', 'Still'], ['slow', 'Slow'], ['fast', 'Fast']] },
      { key: 'shading', label: 'Shading', type: 'select', default: 'flat', options: [['flat', 'Flat'], ['cylinder', 'Round (pillars)']] },
    ],
  });

  // ------------------------------------------------------------------ Gift wrap
  const WRAPS = {
    red: ['#c4121f', '#8e0a14', '#ffd34d', '#b8860b'],
    green: ['#127a32', '#0b4f20', '#ff3040', '#a3101c'],
    blue: ['#1747b8', '#0d2b73', '#f2f2f2', '#9aa8c0'],
    gold: ['#d4a017', '#8a6508', '#c4121f', '#7a0a12'],
  };
  def('xmas-gift', 'Gift wrap', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const [paper, dark, ribbon, ribbonDark] = WRAPS[p.wrap] || WRAPS.red;
    const base = cached(`gift|${p.wrap}|${p.bow}`, w, h, (g) => {
      g.fillStyle = paper; g.fillRect(0, 0, w, h);
      g.fillStyle = dark;
      const s = m / 6;
      for (let y = 0, row = 0; y < h + s; y += s * 0.8, row++) {
        for (let x = row % 2 ? s / 2 : 0; x < w + s; x += s) { starPath(g, x, y, s * 0.16, s * 0.07, 5); g.fill(); }
      }
      const rw = m * 0.13;
      const gv = g.createLinearGradient(w / 2 - rw / 2, 0, w / 2 + rw / 2, 0);
      gv.addColorStop(0, ribbonDark); gv.addColorStop(0.5, ribbon); gv.addColorStop(1, ribbonDark);
      g.fillStyle = gv; g.fillRect(w / 2 - rw / 2, 0, rw, h);
      const gh = g.createLinearGradient(0, h / 2 - rw / 2, 0, h / 2 + rw / 2);
      gh.addColorStop(0, ribbonDark); gh.addColorStop(0.5, ribbon); gh.addColorStop(1, ribbonDark);
      g.fillStyle = gh; g.fillRect(0, h / 2 - rw / 2, w, rw);
      if (p.bow === 'on') bow(g, w / 2, h / 2, m * 0.32, ribbon, ribbonDark);
    });
    ctx.drawImage(base, 0, 0);
    // shimmer sweeping across
    const u = (t % 5) / 5;
    const x = -w * 0.6 + u * w * 2.2;
    const g = ctx.createLinearGradient(x - m * 0.25, 0, x + m * 0.25, m * 0.2);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, true, {
    params: [
      { key: 'wrap', label: 'Paper', type: 'select', default: 'red', options: [['red', 'Red & gold'], ['green', 'Green & red'], ['blue', 'Blue & silver'], ['gold', 'Gold & red']] },
      P.onoff('bow', 'Bow'),
    ],
  });

  // ------------------------------------------------------------------ Wreath
  def('xmas-wreath', 'Wreath', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const cx = w / 2, cy = h / 2 - m * 0.03, R = m * 0.31, th = m * 0.12;
    const base = cached('wreath', w, h, (g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const greens = ['#0b3d1a', '#0f5223', '#146b2c', '#1c8a3a', '#0a2f14', '#2a9a48'];
      for (let i = 0; i < 1100; i++) {
        const a = hash(i * 1.1) * TAU;
        const rr = R + (hash(i * 2.3) - 0.5) * th * 1.5;
        g.fillStyle = greens[i % greens.length];
        g.save();
        g.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        g.rotate(a + (hash(i * 3.7) - 0.5) * 1.8);
        g.beginPath(); g.ellipse(0, 0, th * 0.22, th * 0.045, 0, 0, TAU); g.fill();
        g.restore();
      }
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * TAU + 0.3;
        for (let j = 0; j < 3; j++) {
          const x = cx + Math.cos(a) * R + (hash(k * 5 + j) - 0.5) * th * 0.45;
          const y = cy + Math.sin(a) * R + (hash(k * 7 + j) - 0.5) * th * 0.45;
          const br = th * 0.085;
          const gr = g.createRadialGradient(x - br * 0.3, y - br * 0.3, br * 0.1, x, y, br);
          gr.addColorStop(0, '#ff8a8a'); gr.addColorStop(0.4, '#e0101e'); gr.addColorStop(1, '#7a0008');
          g.fillStyle = gr;
          g.beginPath(); g.arc(x, y, br, 0, TAU); g.fill();
        }
      }
      bow(g, cx, cy + R, m * 0.24, '#e0182a', '#8e0a14');
    });
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + 0.11;
      if (Math.abs(a - Math.PI / 2) < 0.45) continue; // behind the bow
      const rr = R + (i % 2 ? 0.28 : -0.28) * th;
      bulb(ctx, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, m * 0.009, '#ffd9a0', lightLevel(p.mode, i, t));
    }
    ctx.globalCompositeOperation = 'source-over';
  }, true, { params: [P.mode] });

  // ------------------------------------------------------------------ Christmas tree
  def('xmas-tree', 'Christmas tree', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const top = h * 0.1, trunkH = h * 0.07, bottom = h * 0.93 - trunkH;
    const baseW = Math.min(w * 0.9, (bottom - top) * 0.75), cx = w / 2;
    const halfAt = (y) => baseW / 2 * Math.max(0, (y - top) / (bottom - top));
    const pal = PALETTES[p.colors] || PALETTES.multi;

    const base = cached(`tree|${p.sky}|${p.colors}`, w, h, (g) => {
      night(g, w, h, p.sky);
      g.fillStyle = '#4a2a12';
      g.fillRect(cx - baseW * 0.06, bottom - 2, baseW * 0.12, trunkH + 2);
      const tiers = 4;
      for (let i = tiers - 1; i >= 0; i--) {
        const yb = top + (bottom - top) * (i + 1) / tiers;
        const ya = i === 0 ? top : top + (bottom - top) * (i / tiers) * 0.7;
        const hw = halfAt(yb);
        const gr = g.createLinearGradient(cx - hw, 0, cx + hw, 0);
        gr.addColorStop(0, '#06361a'); gr.addColorStop(0.45, '#1f8a40'); gr.addColorStop(1, '#06361a');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(cx, ya);
        g.lineTo(cx + hw, yb);
        g.quadraticCurveTo(cx, yb + (bottom - top) * 0.06, cx - hw, yb);
        g.closePath(); g.fill();
      }
      // gold garland swags
      g.strokeStyle = '#e8c252'; g.lineWidth = Math.max(1.5, m * 0.006); g.setLineDash([m * 0.012, m * 0.008]);
      for (let k = 1; k <= 4; k++) {
        const y1 = top + (bottom - top) * (k / 5 - 0.08), y2 = top + (bottom - top) * (k / 5 + 0.06);
        g.beginPath();
        g.moveTo(cx - halfAt(y1) * 0.85, y1);
        g.quadraticCurveTo(cx, y2 + (bottom - top) * 0.05, cx + halfAt(y2) * 0.85, y2);
        g.stroke();
      }
      g.setLineDash([]);
      // ornaments
      for (let i = 0; i < 22; i++) {
        const y = top + (bottom - top) * (0.18 + 0.78 * hash(i * 4.4 + 9));
        const x = cx + (hash(i * 6.1 + 3) - 0.5) * 2 * halfAt(y) * 0.8;
        const r = m * 0.022;
        const c = pal[i % pal.length];
        const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, c); gr.addColorStop(1, '#000000');
        g.fillStyle = gr;
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
    });
    ctx.drawImage(base, 0, 0);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const y = top + (bottom - top) * (0.1 + 0.88 * hash(i * 1.9 + 1));
      const x = cx + (hash(i * 3.3 + 2) - 0.5) * 2 * halfAt(y) * 0.88;
      bulb(ctx, x, y, m * 0.007, i % 3 ? '#ffd9a0' : pal[i % pal.length], lightLevel(p.mode, i, t));
    }
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.2);
    bulb(ctx, cx, top, m * 0.05 * pulse, '#ffd34d', 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffe680';
    starPath(ctx, cx, top, m * 0.06, m * 0.025, 5); ctx.fill();
    if (p.snow === 'on') flakes(ctx, w, h, t, 120);
  }, true, { params: [P.sky, P.colors, P.mode, P.onoff('snow', 'Snow', 'off')] });

  // ------------------------------------------------------------------ Cozy window
  def('xmas-window', 'Cozy window', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const f = 0.82 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1) + 0.05 * Math.sin(t * 3.1 + 2);
    const g = ctx.createRadialGradient(w * 0.5, h * 0.95, m * 0.05, w * 0.5, h * 0.6, Math.hypot(w, h) * 0.75);
    g.addColorStop(0, `rgb(${Math.min(255, 255 * f) | 0},${(175 * f) | 0},${(75 * f) | 0})`);
    g.addColorStop(1, `rgb(${(110 * f) | 0},${(45 * f) | 0},${(12 * f) | 0})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    if (p.tree === 'on') {
      const tx = w * 0.72, tb = h * 0.98, th = h * 0.55, tw = th * 0.38;
      ctx.fillStyle = '#1c0d03';
      ctx.beginPath(); ctx.moveTo(tx, tb - th); ctx.lineTo(tx + tw, tb); ctx.lineTo(tx - tw, tb); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) {
        const v = 0.15 + 0.8 * hash(i * 2.7);
        const y = tb - th + th * v;
        bulb(ctx, tx + (hash(i * 5.1) - 0.5) * 2 * tw * v * 0.85, y, m * 0.008, PALETTES.multi[i % 6], lightLevel('twinkle', i, t));
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    if (p.curtains === 'on') ctx.drawImage(cached('curtains', w, h, drawCurtains), 0, 0);

    if (p.panes !== 'none') {
      const fw = Math.max(3, m * 0.035);
      ctx.fillStyle = '#f2ede4';
      const cols = p.panes === 'grid' ? 3 : 2, rows = 2;
      for (let i = 1; i < cols; i++) ctx.fillRect(w * i / cols - fw / 2, 0, fw, h);
      for (let j = 1; j < rows; j++) ctx.fillRect(0, h * j / rows - fw / 2, w, fw);
      ctx.lineWidth = fw * 2; ctx.strokeStyle = '#f2ede4'; ctx.strokeRect(0, 0, w, h);
    }
  }, true, {
    params: [
      { key: 'panes', label: 'Window bars', type: 'select', default: 'cross', options: [['cross', 'Cross (4 panes)'], ['grid', 'Grid (6 panes)'], ['none', 'None']] },
      P.onoff('curtains', 'Curtains'), P.onoff('tree', 'Tree inside'),
    ],
  });

  // ------------------------------------------------------------------ Greeting banner
  def('xmas-banner', 'Greeting banner', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    if (p.background === 'red' || p.background === 'green') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      const [a, b] = p.background === 'red' ? ['#3d0005', '#8e0a14'] : ['#021f09', '#0b4f20'];
      g.addColorStop(0, a); g.addColorStop(1, b);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else if (p.background !== 'clear') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }

    // twinkling sparkles
    ctx.fillStyle = '#fff6cc';
    for (let i = 0; i < 40; i++) {
      const a = Math.max(0, Math.sin(t * (1 + hash(i * 3.9) * 2) + hash(i) * TAU));
      sparkle(ctx, hash(i * 7.1) * w, hash(i * 5.3) * h, m * (0.015 + 0.025 * hash(i * 2.2)), a * a);
    }

    const lines = String(p.text || 'Merry Christmas').split('|').map((s) => s.trim()).filter(Boolean);
    const family = p.font === 'serif' ? '700 {px}px Georgia, "Times New Roman", serif' : '{px}px "Segoe Script", "Brush Script MT", cursive';
    const s = scratch('banner', w, h);
    const g = s.ctx;
    let px = h * 0.62 / Math.max(1, lines.length);
    g.font = family.replace('{px}', px);
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    if (widest > w * 0.88) px *= w * 0.88 / widest;
    g.font = family.replace('{px}', Math.round(px));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const gold = g.createLinearGradient(0, h / 2 - px, 0, h / 2 + px);
    gold.addColorStop(0, '#fff3b0'); gold.addColorStop(0.45, '#ffd34d'); gold.addColorStop(0.7, '#b8860b'); gold.addColorStop(1, '#ffe680');
    g.fillStyle = gold;
    const lh = px * 1.15;
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh));
    // moving shine, only on the letters
    g.globalCompositeOperation = 'source-atop';
    const u = (t % 4) / 4, x = -w * 0.3 + u * w * 1.6;
    const sh = g.createLinearGradient(x - m * 0.2, 0, x + m * 0.2, m * 0.15);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.85)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.shadowColor = 'rgba(255,190,60,0.7)';
    ctx.shadowBlur = m * 0.04;
    ctx.drawImage(s.canvas, 0, 0);
    ctx.restore();
  }, true, {
    params: [
      { key: 'text', label: 'Text ( | = new line)', type: 'text', default: 'Merry Christmas' },
      { key: 'font', label: 'Lettering', type: 'select', default: 'script', options: [['script', 'Script'], ['serif', 'Classic serif']] },
      { key: 'background', label: 'Background', type: 'select', default: 'black', options: [['black', 'Black'], ['clear', 'Transparent (show layers below)'], ['red', 'Deep red'], ['green', 'Deep green']] },
    ],
  });

  // ------------------------------------------------------------------ Santa's sleigh
  function drawSleighTeam(g, t) {
    // local units: team spans about x -46..210, y -50..12; facing +x
    g.lineCap = 'round';
    // sleigh body
    g.beginPath();
    g.moveTo(-45, -32); g.quadraticCurveTo(-38, -36, -36, -24); g.lineTo(-34, -12); g.lineTo(14, -12);
    g.quadraticCurveTo(26, -14, 24, -24); g.quadraticCurveTo(31, -20, 28, -8); g.quadraticCurveTo(22, 0, 10, 0);
    g.lineTo(-38, 0); g.quadraticCurveTo(-47, -2, -45, -32); g.closePath(); g.fill();
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(-44, 10); g.lineTo(22, 10); g.quadraticCurveTo(34, 10, 32, 0); g.stroke();
    g.beginPath(); g.moveTo(-30, 0); g.lineTo(-30, 10); g.moveTo(8, 0); g.lineTo(8, 10); g.stroke();
    // sack + Santa
    g.beginPath(); g.arc(-36, -27, 10, 0, TAU); g.fill();
    g.beginPath(); g.arc(-18, -22, 10, 0, TAU); g.fill();
    g.beginPath(); g.arc(-14, -36, 6, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-20, -39); g.lineTo(-8, -40); g.lineTo(-24, -50); g.closePath(); g.fill();
    g.beginPath(); g.arc(-25, -50, 2.5, 0, TAU); g.fill();
    // reins
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(-10, -26); g.quadraticCurveTo(60, -10, 192, -28); g.stroke();
    // reindeer
    [55, 100, 145, 190].forEach((rx, k) => {
      const ry = k % 2 ? -3 : 0;
      const ph = t * 9 + k * 1.3;
      g.beginPath(); g.ellipse(rx, -14 + ry, 16, 7, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(rx + 9, -19 + ry); g.lineTo(rx + 19, -32 + ry); g.lineTo(rx + 23, -28 + ry); g.lineTo(rx + 15, -12 + ry); g.closePath(); g.fill();
      g.beginPath(); g.ellipse(rx + 24, -31 + ry, 6.5, 3.5, -0.25, 0, TAU); g.fill();
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(rx + 20, -34 + ry); g.lineTo(rx + 15, -46 + ry); g.moveTo(rx + 17, -41 + ry); g.lineTo(rx + 11, -44 + ry);
      g.moveTo(rx + 22, -34 + ry); g.lineTo(rx + 25, -47 + ry); g.moveTo(rx + 24, -41 + ry); g.lineTo(rx + 29, -45 + ry);
      g.stroke();
      g.lineWidth = 2.5;
      const fa = 0.6 + 0.5 * Math.sin(ph), ba = 0.6 + 0.5 * Math.sin(ph + 1.8);
      g.beginPath();
      g.moveTo(rx + 9, -9 + ry); g.lineTo(rx + 9 + 13 * Math.sin(fa), -9 + ry + 13 * Math.cos(fa));
      g.moveTo(rx + 5, -9 + ry); g.lineTo(rx + 5 + 12 * Math.sin(fa - 0.4), -9 + ry + 12 * Math.cos(fa - 0.4));
      g.moveTo(rx - 10, -9 + ry); g.lineTo(rx - 10 - 13 * Math.sin(ba), -9 + ry + 13 * Math.cos(ba));
      g.moveTo(rx - 6, -9 + ry); g.lineTo(rx - 6 - 12 * Math.sin(ba - 0.4), -9 + ry + 12 * Math.cos(ba - 0.4));
      g.stroke();
    });
  }

  def('xmas-sleigh', "Santa's sleigh", G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const mx = w * 0.72, my = h * 0.32, mr = m * 0.17;
    const base = cached('sleighsky', w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#02030a'); sky.addColorStop(1, '#0b1d45');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 160; i++) {
        g.globalAlpha = 0.3 + 0.5 * hash(i * 2.9);
        g.beginPath(); g.arc(hash(i * 1.7) * w, hash(i * 3.1) * h * 0.85, Math.max(0.6, m * 0.002 * hash(i * 4.4) + 0.4), 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      const halo = g.createRadialGradient(mx, my, mr, mx, my, mr * 3);
      halo.addColorStop(0, 'rgba(255,250,220,0.28)'); halo.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = halo; g.fillRect(0, 0, w, h);
      const moon = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
      moon.addColorStop(0, '#fffdf0'); moon.addColorStop(1, '#e8dcae');
      g.fillStyle = moon;
      g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      g.fillStyle = 'rgba(120,100,60,0.12)';
      [[0.3, -0.2, 0.18], [-0.35, 0.15, 0.12], [0.05, 0.4, 0.1], [-0.1, -0.45, 0.08]].forEach(([dx, dy, r]) => {
        g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill();
      });
    });
    ctx.drawImage(base, 0, 0);

    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 25; i++) {
      const a = Math.max(0, Math.sin(t * (1.5 + hash(i * 6.3) * 2) + hash(i * 8.1) * TAU));
      sparkle(ctx, hash(i * 9.7) * w, hash(i * 4.9) * h * 0.7, m * 0.012, a * a * a);
    }

    const period = Math.max(6, +p.seconds || 14);
    const pathAt = (tt) => {
      const u = ((tt % period) + period) % period / period;
      return [(-0.35 + u * 1.7) * w, h * 0.58 - Math.sin(u * Math.PI) * h * 0.33];
    };
    const [x, y] = pathAt(t);
    const [x2, y2] = pathAt(t + 0.05);
    const s = m * 0.6 / 260;
    // magic dust trail
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 1; k < 45; k++) {
      const [tx, ty] = pathAt(t - k * 0.035);
      if (tx > x) continue;
      const jx = (hash(k * 3.3 + Math.floor(t * 10)) - 0.5) * m * 0.02;
      const jy = (hash(k * 5.7 + Math.floor(t * 10)) - 0.5) * m * 0.02;
      bulb(ctx, tx - 40 * s + jx, ty + jy, m * 0.006 * (1 - k / 50), k % 3 ? '#ffd34d' : '#ffffff', 1 - k / 45);
    }
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(y2 - y, x2 - x));
    ctx.scale(s, s);
    ctx.fillStyle = ctx.strokeStyle = '#05060c';
    drawSleighTeam(ctx, t);
    ctx.restore();
    // Rudolph's nose
    const ang = Math.atan2(y2 - y, x2 - x);
    const nx = x + (Math.cos(ang) * 220 - Math.sin(ang) * -35) * s;
    const ny = y + (Math.sin(ang) * 220 + Math.cos(ang) * -35) * s;
    ctx.globalCompositeOperation = 'lighter';
    bulb(ctx, nx, ny, m * 0.008, '#ff2020', 0.8 + 0.2 * Math.sin(t * 6));
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [{ key: 'seconds', label: 'Flyby every (s)', type: 'number', min: 6, max: 60, step: 1, default: 14 }],
  });

  // ------------------------------------------------------------------ Window view (fake window on a wall)
  function pine(g, x, base, height, dark) {
    const wd = height * 0.45;
    for (let k = 0; k < 4; k++) {
      const yb = base - height * k * 0.22;
      const yt = yb - height * 0.42;
      const hw = wd * (1 - k * 0.22) / 2;
      g.fillStyle = dark;
      g.beginPath(); g.moveTo(x, yt); g.lineTo(x + hw, yb); g.lineTo(x - hw, yb); g.closePath(); g.fill();
      g.fillStyle = 'rgba(232,240,255,0.9)';
      g.beginPath();
      g.moveTo(x - hw, yb); g.lineTo(x + hw, yb);
      g.lineTo(x + hw * 0.75, yb - height * 0.045); g.lineTo(x - hw * 0.75, yb - height * 0.045);
      g.closePath(); g.fill();
    }
  }

  def('xmas-windowview', 'Window view (snowy night)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const fw = m * 0.06, sill = m * 0.09;
    const ix = fw, iy = fw, iw = w - 2 * fw, ih = h - fw - sill;
    const im = Math.min(iw, ih);

    const scene = cached('winview-scene', w, h, (g) => {
      g.save();
      g.beginPath(); g.rect(ix, iy, iw, ih); g.clip();
      const sky = g.createLinearGradient(0, iy, 0, iy + ih * 0.7);
      sky.addColorStop(0, '#020614'); sky.addColorStop(1, '#13306a');
      g.fillStyle = sky; g.fillRect(ix, iy, iw, ih);
      g.fillStyle = '#fff';
      for (let i = 0; i < 70; i++) {
        g.globalAlpha = 0.3 + 0.6 * hash(i * 2.2);
        g.beginPath(); g.arc(ix + hash(i * 1.9) * iw, iy + hash(i * 3.7) * ih * 0.5, Math.max(0.6, im * 0.003), 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      const mx = ix + iw * 0.76, my = iy + ih * 0.2, mr = im * 0.08;
      const halo = g.createRadialGradient(mx, my, mr, mx, my, mr * 4);
      halo.addColorStop(0, 'rgba(255,250,220,0.3)'); halo.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = halo; g.fillRect(ix, iy, iw, ih);
      g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      // far hills, far pines
      g.fillStyle = '#8fa3c6';
      g.beginPath(); g.moveTo(ix, iy + ih);
      for (let i = 0; i <= 40; i++) { const x = ix + i / 40 * iw; g.lineTo(x, iy + ih * (0.62 - 0.05 * Math.sin(i * 0.35) - 0.03 * Math.sin(i * 0.9))); }
      g.lineTo(ix + iw, iy + ih); g.closePath(); g.fill();
      for (let i = 0; i < 14; i++) pine(g, ix + hash(i * 4.4) * iw, iy + ih * (0.66 + 0.04 * hash(i * 1.3)), im * (0.1 + 0.06 * hash(i * 2.9)), '#0d2a1f');
      // near ground
      const gr = g.createLinearGradient(0, iy + ih * 0.72, 0, iy + ih);
      gr.addColorStop(0, '#c9d6ec'); gr.addColorStop(1, '#f4f8ff');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(ix, iy + ih);
      for (let i = 0; i <= 40; i++) { const x = ix + i / 40 * iw; g.lineTo(x, iy + ih * (0.76 - 0.03 * Math.sin(i * 0.5 + 1))); }
      g.lineTo(ix + iw, iy + ih); g.closePath(); g.fill();
      // cabin with warm windows
      const cx = ix + iw * 0.38, cb = iy + ih * 0.8, cw = im * 0.26, ch = im * 0.15;
      g.fillStyle = '#2a170b'; g.fillRect(cx - cw / 2, cb - ch, cw, ch);
      g.fillRect(cx + cw * 0.22, cb - ch - im * 0.13, cw * 0.1, im * 0.1);
      g.fillStyle = '#1a0e06';
      g.beginPath(); g.moveTo(cx - cw * 0.62, cb - ch); g.lineTo(cx, cb - ch - im * 0.12); g.lineTo(cx + cw * 0.62, cb - ch); g.closePath(); g.fill();
      g.fillStyle = '#f2f6ff';
      g.beginPath(); g.moveTo(cx - cw * 0.62, cb - ch); g.lineTo(cx, cb - ch - im * 0.12); g.lineTo(cx + cw * 0.62, cb - ch);
      g.lineTo(cx + cw * 0.5, cb - ch - im * 0.015); g.lineTo(cx, cb - ch - im * 0.1); g.lineTo(cx - cw * 0.5, cb - ch - im * 0.015); g.closePath(); g.fill();
      // near pines
      pine(g, ix + iw * 0.1, iy + ih * 0.95, im * 0.5, '#06180e');
      pine(g, ix + iw * 0.92, iy + ih * 0.97, im * 0.42, '#06180e');
      g.restore();
    });
    ctx.drawImage(scene, 0, 0);

    // cabin windows flicker, stars twinkle, snow falls (inside the glass only)
    ctx.save();
    ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
    const f = 0.8 + 0.12 * Math.sin(t * 6.1) + 0.08 * Math.sin(t * 11.3);
    const cx = ix + iw * 0.38, cb = iy + ih * 0.8, cw = im * 0.26, ch = im * 0.15;
    ctx.fillStyle = `rgb(255,${(180 * f) | 0},${(70 * f) | 0})`;
    ctx.fillRect(cx - cw * 0.35, cb - ch * 0.7, cw * 0.22, ch * 0.35);
    ctx.fillRect(cx + cw * 0.1, cb - ch * 0.7, cw * 0.22, ch * 0.35);
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 12; i++) {
      const a = Math.max(0, Math.sin(t * (1.5 + hash(i * 6.6) * 2) + hash(i * 3.1) * TAU));
      sparkle(ctx, ix + hash(i * 8.3) * iw, iy + hash(i * 5.9) * ih * 0.45, im * 0.015, a * a * a);
    }
    ctx.translate(ix, iy);
    flakes(ctx, iw, ih, t, { light: 90, medium: 180, heavy: 360 }[p.snow] || 180);
    ctx.restore();

    // frame, bars, frost, curtains
    const frame = cached(`winview-frame|${p.panes}|${p.frame}|${p.curtains}`, w, h, (g) => {
      const col = p.frame === 'wood' ? '#6b4423' : '#f2ede4';
      const hi = p.frame === 'wood' ? '#8a5a30' : '#ffffff';
      for (const [px, py] of [[0, 0], [1, 0], [0, 1], [1, 1]].slice(0, p.panes === 'none' ? 1 : 4)) {
        const fx = p.panes === 'none' ? ix + iw / 2 : ix + iw * (px ? 0.75 : 0.25);
        const fy = p.panes === 'none' ? iy + ih : iy + ih * (py ? 1 : 0.5);
        const r = im * 0.22;
        const fr = g.createRadialGradient(fx, fy, 0, fx, fy, r);
        fr.addColorStop(0, 'rgba(255,255,255,0.55)'); fr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = fr; g.fillRect(ix, iy, iw, ih);
      }
      g.fillStyle = col;
      g.fillRect(0, 0, w, fw); g.fillRect(0, 0, fw, h - sill); g.fillRect(w - fw, 0, fw, h - sill);
      const bar = m * 0.025;
      if (p.panes !== 'none') {
        const cols = p.panes === 'grid' ? 3 : 2;
        for (let i = 1; i < cols; i++) g.fillRect(ix + iw * i / cols - bar / 2, iy, bar, ih);
        g.fillRect(ix, iy + ih / 2 - bar / 2, iw, bar);
      }
      g.fillStyle = hi; g.fillRect(0, h - sill, w, sill * 0.35);
      g.fillStyle = col; g.fillRect(0, h - sill * 0.65, w, sill * 0.65);
      if (p.curtains === 'on') drawCurtains(g, w, h - sill * 0.4);
    });
    ctx.drawImage(frame, 0, 0);
  }, true, {
    params: [
      { key: 'panes', label: 'Window bars', type: 'select', default: 'cross', options: [['cross', 'Cross (4 panes)'], ['grid', 'Grid (6 panes)'], ['none', 'None']] },
      { key: 'frame', label: 'Frame', type: 'select', default: 'white', options: [['white', 'White'], ['wood', 'Wood']] },
      P.onoff('curtains', 'Curtains'),
      { key: 'snow', label: 'Snow', type: 'select', default: 'medium', options: [['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']] },
    ],
  });

  // ------------------------------------------------------------------ Garland (strip along the top of a wall)
  def('xmas-garland', 'Garland', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const k = Math.max(1, Math.round(w / (h * 2.4)));
    const sw = w / k;
    const th = Math.min(h * 0.3, sw * 0.18);
    const top = th * 0.75;
    const drop = p.ornaments === 'on' ? th * 1.15 : 0;
    const sag = Math.max(0, Math.min(h - top - th * 0.6 - drop, sw * 0.3));
    const at = (j, u) => [j * sw + u * sw, top + Math.sin(u * Math.PI) * sag];
    const normal = (u) => { const ty = sag * Math.PI / sw * Math.cos(u * Math.PI); const l = Math.hypot(1, ty); return [-ty / l, 1 / l]; };
    const pal = PALETTES[p.colors] || PALETTES.warm;

    const base = cached(`garland|${p.ornaments}|${p.bows}`, w, h, (g) => {
      const greens = ['#0b3d1a', '#0f5223', '#146b2c', '#1c8a3a', '#0a2f14', '#2a9a48'];
      for (let j = 0; j < k; j++) {
        const n = Math.round(sw / th * 60);
        for (let i = 0; i < n; i++) {
          const u = hash(j * 1000 + i * 1.3);
          const [x, y] = at(j, u);
          const [nx, ny] = normal(u);
          const off = (hash(i * 2.1 + j * 7) - 0.5) * th;
          g.fillStyle = greens[i % greens.length];
          g.save();
          g.translate(x + nx * off, y + ny * off);
          g.rotate(hash(i * 3.3 + j) * TAU);
          g.beginPath(); g.ellipse(0, 0, th * 0.28, th * 0.05, 0, 0, TAU); g.fill();
          g.restore();
        }
        if (p.ornaments === 'on') {
          [[0.5, 0.42], [0.27, 0.28], [0.73, 0.28]].forEach(([u, rs], q) => {
            const [x, y] = at(j, u);
            const r = th * rs;
            const hang = th * (q ? 0.25 : 0.45);
            g.strokeStyle = '#d4af37'; g.lineWidth = Math.max(1, th * 0.03);
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + hang); g.stroke();
            const c = PALETTES.multi[(j * 3 + q) % 6];
            const gr = g.createRadialGradient(x - r * 0.35, y + hang + r - r * 0.35, r * 0.1, x, y + hang + r, r);
            gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, c); gr.addColorStop(1, '#000000');
            g.fillStyle = gr; g.beginPath(); g.arc(x, y + hang + r, r, 0, TAU); g.fill();
            g.fillStyle = '#d4af37'; g.fillRect(x - r * 0.3, y + hang - r * 0.05, r * 0.6, r * 0.25);
          });
        }
      }
      if (p.bows === 'on') for (let j = 0; j <= k; j++) bow(g, j * sw, top, th * 1.5, '#e0182a', '#8e0a14');
    });
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0);

    ctx.globalCompositeOperation = 'lighter';
    let idx = 0;
    for (let j = 0; j < k; j++) {
      const n = Math.max(4, Math.round(sw / (th * 0.8)));
      for (let q = 1; q < n; q++) {
        const u = q / n;
        const [x, y] = at(j, u);
        const [nx, ny] = normal(u);
        const off = (q % 2 ? 0.25 : -0.25) * th;
        bulb(ctx, x + nx * off, y + ny * off, th * 0.1, pal[idx % pal.length], lightLevel(p.mode, idx, t));
        idx++;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [{ ...P.colors, default: 'warm' }, P.mode, P.onoff('ornaments', 'Ornaments'), P.onoff('bows', 'Bows')],
  });

  // ------------------------------------------------------------------ Christmas show (playlist)
  const PLAYLISTS = {
    wall: [['xmas-snow'], ['xmas-sleigh'], ['xmas-tree'], ['xmas-banner'], ['xmas-lights', { layout: 'swags' }]],
    trim: [['xmas-garland'], ['xmas-lights', { layout: 'top' }], ['xmas-icicles'], ['xmas-garland', { mode: 'chase', colors: 'multi' }], ['xmas-lights', { layout: 'swags', colors: 'redgreen' }]],
    boxes: [['xmas-gift'], ['xmas-gift', { wrap: 'green' }], ['xmas-candy'], ['xmas-gift', { wrap: 'blue' }], ['xmas-lights', { layout: 'edges', colors: 'warm' }], ['xmas-gift', { wrap: 'gold' }]],
    window: [['xmas-windowview'], ['xmas-windowview', { curtains: 'off', snow: 'heavy' }], ['xmas-window']],
  };
  PLAYLISTS.all = [...PLAYLISTS.wall, ['xmas-windowview'], ['xmas-garland'], ['xmas-gift'], ['xmas-candy']];

  function drawScene(ctx, w, h, t, info, [id, over]) {
    const d = M.CONTENT[id];
    ctx.save();
    d.draw(ctx, w, h, t, { ...info, params: resolveParams(d, over) });
    ctx.restore();
  }

  def('xmas-show', 'Christmas show (auto-cycle)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const list = PLAYLISTS[p.playlist] || PLAYLISTS.wall;
    const dur = Math.max(5, +p.seconds || 20);
    const fade = Math.min(2, dur * 0.15);
    const pos = t / dur + (p.sync === 'stagger' ? info.index : 0);
    const k = Math.floor(pos);
    const into = (pos - k) * dur;
    const at = (n) => list[((n % list.length) + list.length) % list.length];
    drawScene(ctx, w, h, t, info, at(k));
    if (into < fade && list.length > 1) {
      const s = scratch('show', w, h);
      drawScene(s.ctx, w, h, t, info, at(k - 1));
      ctx.globalAlpha = 1 - into / fade;
      ctx.drawImage(s.canvas, 0, 0);
      ctx.globalAlpha = 1;
    }
  }, true, {
    params: [
      { key: 'playlist', label: 'Playlist', type: 'select', default: 'wall', options: [['wall', 'Wall scenes'], ['trim', 'Garland & top strip'], ['boxes', 'Presents & boxes'], ['window', 'Window view'], ['all', 'Everything']] },
      { key: 'seconds', label: 'Seconds per scene', type: 'number', min: 5, max: 120, step: 1, default: 20 },
      { key: 'sync', label: 'Surfaces', type: 'select', default: 'sync', options: [['sync', 'Change together'], ['stagger', 'Different scene each']] },
    ],
  });
})();

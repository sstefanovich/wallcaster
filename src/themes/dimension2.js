'use strict';
// More 3D illusions: spinning cube, shattering wall, synthwave terrain, vortex, liquid wall,
// flipping tiles, warp-speed starfield and a hologram scan. Several coordinate across surfaces.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { cached, glow, noise, fract, clamp01, ease, hash, hueHex, TAU } = M.fx;
  const G = '3D illusions';

  const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
  const NEON = { rainbow: null, cyan: 190, magenta: 300, gold: 45, red: 0, green: 130 };
  const neonHue = (name, t, k = 0) => (NEON[name] == null ? (t * 40 + k * 60) : NEON[name]);
  const neonOpts = [['rainbow', 'Rainbow'], ['cyan', 'Cyan'], ['magenta', 'Magenta'], ['gold', 'Gold'], ['red', 'Red'], ['green', 'Green']];

  // ------------------------------------------------------------- Spinning cube
  const CUBE_V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  const CUBE_F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]];
  const FACE_HUES = [0, 120, 220, 45, 290, 180];
  def('dim-spincube', 'Floating spinning cube', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const ay = t * 0.7, ax = 0.5 + Math.sin(t * 0.4) * 0.35;
    const bob = Math.sin(t * 1.1) * m * 0.04;
    const size = m * 0.22, f = 4.5;
    const rot = ([x, y, z]) => {
      const x1 = x * Math.cos(ay) + z * Math.sin(ay), z1 = -x * Math.sin(ay) + z * Math.cos(ay);
      const y2 = y * Math.cos(ax) - z1 * Math.sin(ax), z2 = y * Math.sin(ax) + z1 * Math.cos(ax);
      return [x1, y2, z2];
    };
    const V = CUBE_V.map(rot);
    const P = V.map(([x, y, z]) => { const s = f / (f + z); return [w / 2 + x * size * s, h / 2 - m * 0.04 + bob + y * size * s]; });
    // floor shadow shrinks as the cube rises
    ctx.fillStyle = `rgba(${p.style === 'neon' ? '80,200,255' : '0,0,0'},${p.style === 'neon' ? 0.15 : 0.5})`;
    ctx.beginPath(); ctx.ellipse(w / 2, h / 2 + size * 1.9, size * (1.3 - bob / m), size * 0.25, 0, 0, TAU); ctx.fill();
    // face winding gives inward normals: a face is toward the camera (−z) when n.z > 0.
    // L points toward the light (up-left, in front), so brightness = −n·L.
    const L = [-0.4, -0.8, -0.5];
    const faces = CUBE_F.map((idx, fi) => {
      const [a, b, c] = idx.map((i) => V[i]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const nl = Math.hypot(...n);
      const z = idx.reduce((s, i) => s + V[i][2], 0) / 4;
      const light = Math.max(0, -(n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / (nl * Math.hypot(...L)));
      return { idx, fi, z, facing: n[2] > 0, light };
    }).sort((a, b) => b.z - a.z);
    for (const F of faces) {
      if (p.style !== 'glass' && !F.facing) continue;
      ctx.beginPath(); F.idx.forEach((i, k) => (k ? ctx.lineTo(...P[i]) : ctx.moveTo(...P[i]))); ctx.closePath();
      const hue = p.style === 'color' ? FACE_HUES[F.fi] : neonHue(p.color, t);
      if (p.style === 'neon') {
        ctx.fillStyle = hsl(hue, 100, 8 + 12 * F.light, 0.9); ctx.fill();
        ctx.strokeStyle = hsl(hue, 100, 65); ctx.lineWidth = Math.max(2, m * 0.008);
        ctx.shadowColor = hsl(hue, 100, 60); ctx.shadowBlur = m * 0.03; ctx.stroke(); ctx.shadowBlur = 0;
      } else if (p.style === 'glass') {
        ctx.fillStyle = hsl(hue, 80, 50 + 30 * F.light, F.facing ? 0.22 : 0.1); ctx.fill();
        ctx.strokeStyle = hsl(hue, 100, 80, 0.9); ctx.lineWidth = Math.max(1.5, m * 0.005); ctx.stroke();
      } else {
        ctx.fillStyle = hsl(hue, 75, 18 + 45 * F.light); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(1, m * 0.004); ctx.stroke();
      }
    }
  }, true, {
    params: [
      { key: 'style', label: 'Style', type: 'select', default: 'neon', options: [['neon', 'Neon'], ['color', 'Solid colors'], ['glass', 'Glass']] },
      { key: 'color', label: 'Neon color', type: 'select', default: 'cyan', options: neonOpts },
    ],
  });

  // ------------------------------------------------------------- Shattering wall
  const SKINS = {
    brick: (g, w, h) => {
      g.fillStyle = '#6b6058'; g.fillRect(0, 0, w, h);
      const bh = Math.max(8, h / 14), bw = bh * 2.2;
      for (let r = 0; r * bh < h; r++) for (let k = -1; k * bw < w; k++) {
        const x = k * bw + (r % 2 ? bw / 2 : 0);
        g.fillStyle = ['#9c4a32', '#a85538', '#8e4129', '#b05e3e'][(r * 7 + k * 3 + 40) % 4];
        g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
      }
    },
    plaster: (g, w, h) => {
      g.fillStyle = '#e8e4dc'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${0.03 * hash(i)})`; g.fillRect(hash(i * 3) * w, hash(i * 5) * h, 6, 6); }
    },
    ice: (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d8f3ff'); gr.addColorStop(1, '#7cc4e8');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 30; i++) { g.beginPath(); g.moveTo(hash(i) * w, hash(i * 2) * h); g.lineTo(hash(i * 3) * w, hash(i * 4) * h); g.stroke(); }
    },
    stone: (g, w, h) => {
      g.fillStyle = '#5c5e63'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `hsl(220,4%,${30 + 20 * hash(i)}%)`;
        g.beginPath(); g.ellipse(hash(i * 3) * w, hash(i * 7) * h, w * 0.08, h * 0.06, hash(i) * 3, 0, TAU); g.fill();
      }
    },
  };
  def('dim-shatter', 'Wall shatters (and rebuilds)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const cycle = 11;
    const offset = p.sync === 'stagger' ? info.index * 1.5 : 0;
    const c = fract((t + offset) / cycle) * cycle;
    const k = Math.floor((t + offset) / cycle);
    // the void behind the wall
    const vg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
    const hue = p.behind === 'fire' ? 20 : p.behind === 'space' ? 250 : 190;
    vg.addColorStop(0, hsl(hue, 100, p.behind === 'space' ? 12 : 45)); vg.addColorStop(1, '#000');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    if (p.behind === 'space') {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 120; i++) { const z = fract(hash(i) + t * 0.1); const s = 1 / (1.05 - z); ctx.globalAlpha = z; ctx.fillRect(w / 2 + (hash(i * 3) - 0.5) * w * 0.2 * s, h / 2 + (hash(i * 5) - 0.5) * h * 0.2 * s, 2, 2); }
      ctx.globalAlpha = 1;
    } else {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 30; i++) glow(ctx, hash(i * 3 + k) * w, h - fract(t * 0.2 + hash(i)) * h, m * 0.01, hueHex(hue), 0.6);
      ctx.globalCompositeOperation = 'source-over';
    }
    // break timeline: tf runs 0→3.5 while falling, holds, then runs back (rewind)
    const tf = c < 2 ? 0 : c < 5.5 ? c - 2 : c < 8.5 ? 3.5 : Math.max(0, (11 - c) * 1.4);
    const skin = cached(`skin|${p.surface}`, w, h, SKINS[p.surface] || SKINS.brick);
    const ix = w * (0.3 + 0.4 * hash(k * 3.3)), iy = h * (0.3 + 0.4 * hash(k * 5.1));
    if (tf <= 0) {
      ctx.drawImage(skin, 0, 0);
      if (c > 0.6 && c < 2.1) { // cracks spreading from the impact point
        const g = ease((c - 0.6) / 1.2);
        ctx.strokeStyle = 'rgba(15,10,10,0.85)'; ctx.lineWidth = Math.max(1, m * 0.004);
        for (let i = 0; i < 14; i++) {
          const a = i / 14 * TAU + hash(i + k) * 0.4;
          ctx.beginPath(); ctx.moveTo(ix, iy);
          let x = ix, y = iy;
          for (let s = 1; s <= 5; s++) {
            const r = m * 0.12 * s * g;
            x = ix + Math.cos(a + (hash(i * 9 + s) - 0.5) * 0.5) * r; y = iy + Math.sin(a + (hash(i * 9 + s) - 0.5) * 0.5) * r;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        if (c < 0.8) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, ix, iy, m * 0.05, '#ffffff', 1 - (c - 0.6) / 0.2); ctx.globalCompositeOperation = 'source-over'; }
      }
      return;
    }
    // shards: jittered grid split into triangles
    const nx = 9, ny = 6;
    const pt = (i, j) => {
      const edgeX = i === 0 || i === nx, edgeY = j === 0 || j === ny;
      return [(i + (edgeX ? 0 : (hash(i * 13 + j * 7) - 0.5) * 0.7)) / nx * w, (j + (edgeY ? 0 : (hash(i * 5 + j * 17) - 0.5) * 0.7)) / ny * h];
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = pt(i, j), b = pt(i + 1, j), cc = pt(i + 1, j + 1), d = pt(i, j + 1);
      for (const [tri, sid] of [[[a, b, cc], 0], [[a, cc, d], 1]]) {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const dist = Math.hypot(cx - ix, cy - iy) / Math.hypot(w, h);
        const lt = Math.max(0, tf - dist * 1.2);
        if (lt <= 0) { // still in place
          ctx.save(); ctx.beginPath(); ctx.moveTo(...tri[0]); ctx.lineTo(...tri[1]); ctx.lineTo(...tri[2]); ctx.closePath(); ctx.clip();
          ctx.drawImage(skin, 0, 0); ctx.restore();
          continue;
        }
        const id = i * 31 + j * 7 + sid;
        const dx = (cx - ix) / m * 0.6 * lt * m + (hash(id) - 0.5) * m * 0.2 * lt;
        const dy = 0.5 * h * 1.3 * lt * lt - m * 0.15 * lt;
        const sc = 1 + 0.35 * lt; // flies toward you as it falls
        const ang = (hash(id * 3) - 0.5) * 4 * lt;
        ctx.save();
        ctx.translate(cx + dx, cy + dy); ctx.rotate(ang); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
        ctx.beginPath(); ctx.moveTo(...tri[0]); ctx.lineTo(...tri[1]); ctx.lineTo(...tri[2]); ctx.closePath();
        ctx.save(); ctx.clip(); ctx.drawImage(skin, 0, 0);
        ctx.fillStyle = `rgba(0,0,0,${0.35 * Math.abs(Math.sin(ang))})`; ctx.fillRect(0, 0, w, h); ctx.restore();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
    }
  }, true, {
    params: [
      { key: 'surface', label: 'Wall looks like', type: 'select', default: 'brick', options: [['brick', 'Brick'], ['plaster', 'White wall'], ['stone', 'Stone'], ['ice', 'Ice']] },
      { key: 'behind', label: 'Behind the wall', type: 'select', default: 'space', options: [['space', 'Outer space'], ['fire', 'Fire glow'], ['energy', 'Blue energy']] },
      { key: 'sync', label: 'Surfaces', type: 'select', default: 'stagger', options: [['stagger', 'One after another'], ['sync', 'Together']] },
    ],
  });

  // ------------------------------------------------------------- Synthwave terrain
  def('dim-terrain', 'Flying over neon mountains', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const hor = h * 0.46;
    ctx.drawImage(cached(`terrain-sky|${p.sun}`, w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#05001a'); sky.addColorStop(1, '#3a0a4a');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#000'; g.fillRect(0, hor, w, h - hor);
      if (p.sun === 'on') {
        const r = m * 0.28, sx = w / 2, sy = hor;
        const sg = g.createLinearGradient(0, sy - r, 0, sy);
        sg.addColorStop(0, '#ffe14d'); sg.addColorStop(1, '#ff2d8a');
        g.save(); g.beginPath(); g.arc(sx, sy, r, Math.PI, 0); g.clip();
        g.fillStyle = sg; g.fillRect(sx - r, sy - r, r * 2, r);
        g.fillStyle = '#3a0a4a';
        for (let i = 0; i < 7; i++) { const y = sy - r * 0.45 + i * r * 0.07; g.fillRect(sx - r, y, r * 2, r * 0.012 * (i + 1)); }
        g.restore();
      }
    }), 0, 0);
    const hue = neonHue(p.color, t);
    const rows = 26, cols = 28, f = h * 0.55, camH = 1.2;
    const scroll = fract(t * 0.6);
    const height = (X, Z) => {
      const side = Math.min(1, Math.abs(X) / 7);
      return side * side * 3.2 * noise(X * 0.6 + 50) * (0.5 + noise(Z * 0.35));
    };
    const proj = (X, Zw) => {
      const z = Zw;
      const Y = height(X, Zw + Math.floor(t * 0.6));
      return [w / 2 + X / z * f * 0.5, hor + (camH - Y) / z * f * 0.5];
    };
    ctx.lineWidth = Math.max(1, m * 0.003);
    for (let r = rows; r >= 1; r--) {
      const z = r - scroll + 0.2;
      const a = clamp01(1.4 - z / rows);
      ctx.strokeStyle = hsl(hue, 100, 60, a);
      ctx.beginPath();
      for (let cI = -cols / 2; cI <= cols / 2; cI++) ctx.lineTo(...proj(cI * 0.7, z));
      ctx.stroke();
    }
    for (let cI = -cols / 2; cI <= cols / 2; cI++) {
      ctx.strokeStyle = hsl(hue, 100, 60, 0.7);
      ctx.beginPath();
      for (let r = rows; r >= 1; r--) ctx.lineTo(...proj(cI * 0.7, r - scroll + 0.2));
      ctx.stroke();
    }
  }, true, {
    params: [
      { key: 'color', label: 'Grid color', type: 'select', default: 'magenta', options: neonOpts },
      { key: 'sun', label: 'Sunset', type: 'select', default: 'on', options: [['on', 'On'], ['off', 'Off']] },
    ],
  });

  // ------------------------------------------------------------- Vortex
  def('dim-vortex', 'Vortex / wormhole', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const cx = w / 2 + Math.sin(t * 0.5) * w * 0.05, cy = h / 2 + Math.cos(t * 0.37) * h * 0.05;
    const speed = { slow: 0.3, medium: 0.6, fast: 1.2 }[p.speed] || 0.6;
    const R = Math.hypot(w, h) * 0.6;
    const N = 26, seg = 24;
    ctx.globalCompositeOperation = 'lighter';
    for (let j = N - 1; j >= 0; j--) {
      const z = (j + 1 - fract(t * speed * 2)) / N;
      const r = R * Math.pow(1 - z, 2.2) + m * 0.01;
      const twist = z * 6 + t * (p.spin === 'on' ? 0.8 : 0);
      const ring = j + Math.floor(t * speed * 2);
      const hue = neonHue(p.color, t, ring * 0.3);
      ctx.lineWidth = Math.max(1, (1 - z) * m * 0.03);
      for (let s = 0; s < seg; s += 2) {
        const a0 = s / seg * TAU + twist, a1 = (s + 1) / seg * TAU + twist;
        ctx.strokeStyle = hsl(hue + s * 4, 100, 55, (1 - z) * 0.9);
        ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
      }
    }
    glow(ctx, cx, cy, m * 0.05, '#ffffff', 0.6);
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'color', label: 'Color', type: 'select', default: 'rainbow', options: neonOpts },
      { key: 'speed', label: 'Speed', type: 'select', default: 'medium', options: [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast']] },
      { key: 'spin', label: 'Spin', type: 'select', default: 'on', options: [['on', 'On'], ['off', 'Off']] },
    ],
  });

  // ------------------------------------------------------------- Liquid wall (ripples)
  def('dim-ripple', 'Wall turns to liquid', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const water = p.style === 'water';
    if (water) {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d4f78'); g.addColorStop(1, '#03203a');
      ctx.fillStyle = g;
    } else ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    // drops land at random places; rings spread out and fade
    const drops = [];
    const every = 1.3;
    const kNow = Math.floor(t / every);
    for (let k = kNow - 4; k <= kNow; k++) {
      const age = t - k * every;
      if (age < 0) continue;
      drops.push([hash(k * 3.1 + info.index) * w, hash(k * 7.7 + info.index) * h, age]);
    }
    const H = (x, y) => {
      let s = 0;
      for (const [dx, dy, age] of drops) {
        const r = Math.hypot(x - dx, y - dy) / m;
        const front = age * 0.45;
        s += Math.sin((r - front) * 30) * Math.exp(-Math.abs(r - front) * 6) * Math.exp(-age * 0.45) * (r < front + 0.1 ? 1 : 0);
      }
      return s;
    };
    const nx = 48, ny = Math.round(48 * h / w);
    const amp = m * 0.055;
    const hue = neonHue(p.color, t);
    ctx.lineWidth = Math.max(1, m * 0.0025);
    for (const dir of [0, 1]) {
      const outer = dir ? nx : ny, inner = dir ? ny : nx;
      for (let a = 0; a <= outer; a++) {
        ctx.beginPath();
        let lit = 0;
        for (let b = 0; b <= inner; b++) {
          const x = (dir ? a : b) / (dir ? nx : nx) * w, y = (dir ? b : a) / ny * h;
          const v = H(x, y);
          lit += v;
          ctx.lineTo(x + v * amp * 0.3, y - v * amp);
        }
        const l = 45 + 30 * clamp01(Math.abs(lit / inner) * 4);
        ctx.strokeStyle = water ? `hsla(195,90%,${l + 15}%,0.55)` : hsl(hue, 100, l, 0.85);
        ctx.stroke();
      }
    }
    if (water) { // light glints on ring crests
      ctx.globalCompositeOperation = 'lighter';
      for (const [dx, dy, age] of drops) glow(ctx, dx, dy, m * 0.04 * Math.exp(-age), '#bfefff', Math.exp(-age * 1.5));
      ctx.globalCompositeOperation = 'source-over';
    }
  }, true, {
    params: [
      { key: 'style', label: 'Style', type: 'select', default: 'water', options: [['water', 'Water'], ['neon', 'Neon grid']] },
      { key: 'color', label: 'Neon color', type: 'select', default: 'cyan', options: neonOpts },
    ],
  });

  // ------------------------------------------------------------- Flipping tiles
  const TILE_PALS = {
    bold: ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#bf5af2'],
    christmas: ['#c41e3a', '#1f7a3a', '#f5f1e6', '#d4aa3c'],
    halloween: ['#ff7a1a', '#1a1a1a', '#7d2ae8', '#9dff4f'],
    mono: ['#f2f2f2', '#1c1c1c'],
  };
  def('dim-flip', 'Flipping tiles', G, (ctx, w, h, t, info) => {
    const p = info.params;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const pal = TILE_PALS[p.colors] || TILE_PALS.bold;
    const n = { large: 4, medium: 7, small: 12 }[p.size] || 7;
    const ts = Math.min(w, h) / n;
    const nx = Math.ceil(w / ts), ny = Math.ceil(h / ts);
    const period = 3.2, flipDur = 0.7;
    const surf = info.index * 0.9; // the wave travels on from one surface to the next
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let delay;
      const u = (i + 0.5) / nx, v = (j + 0.5) / ny;
      if (p.wave === 'center') delay = Math.hypot(u - 0.5, (v - 0.5) * ny / nx) * 1.8;
      else if (p.wave === 'random') delay = hash(i * 17 + j * 31) * 1.8;
      else delay = (u + v) * 0.9;
      const lt = t - delay - surf;
      const k = Math.floor(lt / period);
      const ph = clamp01((lt - k * period) / flipDur);
      const ang = ease(ph) * Math.PI;
      const sx = Math.abs(Math.cos(ang));
      const col = pal[((ang < Math.PI / 2 ? k : k + 1) % pal.length + pal.length) % pal.length];
      const x = i * ts + ts / 2, y = j * ts + ts / 2;
      const gap = Math.max(1, ts * 0.04);
      ctx.save();
      ctx.translate(x, y);
      const lift = Math.sin(ang) * 0.12; // tiles grow slightly as they turn, as if closer
      ctx.scale(Math.max(0.02, sx) * (1 + lift), 1 + lift);
      ctx.fillStyle = col;
      ctx.fillRect(-ts / 2 + gap, -ts / 2 + gap, ts - gap * 2, ts - gap * 2);
      ctx.fillStyle = `rgba(${ang < Math.PI / 2 ? '0,0,0' : '255,255,255'},${0.45 * Math.sin(ang)})`;
      ctx.fillRect(-ts / 2 + gap, -ts / 2 + gap, ts - gap * 2, ts - gap * 2);
      ctx.restore();
    }
  }, true, {
    params: [
      { key: 'wave', label: 'Wave', type: 'select', default: 'diagonal', options: [['diagonal', 'Diagonal sweep'], ['center', 'From the center'], ['random', 'Random']] },
      { key: 'colors', label: 'Colors', type: 'select', default: 'bold', options: [['bold', 'Bold'], ['christmas', 'Christmas'], ['halloween', 'Halloween'], ['mono', 'Black & white']] },
      { key: 'size', label: 'Tile size', type: 'select', default: 'medium', options: [['large', 'Large'], ['medium', 'Medium'], ['small', 'Small']] },
    ],
  });

  // ------------------------------------------------------------- Warp speed
  def('dim-warp', 'Warp speed starfield', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    // speed ramps: cruise → jump to warp → cruise
    const cyc = fract(t / 14);
    const warp = p.mode === 'cruise' ? 0 : p.mode === 'warp' ? 1 : ease((cyc - 0.4) / 0.15) * (1 - ease((cyc - 0.85) / 0.1));
    const cx = w / 2, cy = h / 2;
    const N = 260;
    ctx.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const speed = 0.08 + 0.9 * warp;
      const z = 1 - fract(hash(i * 3.3) + t * speed * (0.6 + 0.4 * hash(i)));
      const a = hash(i * 7.1) * TAU, r0 = 0.05 + hash(i * 1.7) * 0.95;
      const proj = (zz) => { const s = 0.12 / Math.max(0.02, zz); return [cx + Math.cos(a) * r0 * s * w * 0.5, cy + Math.sin(a) * r0 * s * h * 0.5]; };
      const [x1, y1] = proj(z);
      const [x0, y0] = proj(z + 0.02 + warp * 0.25);
      const b = clamp01((1 - z) * 1.5);
      ctx.strokeStyle = warp > 0.3 ? `hsla(${200 + 40 * hash(i)},80%,${70 + 30 * b}%,${b})` : `rgba(255,255,255,${b})`;
      ctx.lineWidth = Math.max(1, m * 0.004 * (1 - z) * 1.5);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    if (warp > 0.5) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, cy, m * 0.08, '#9fd0ff', (warp - 0.5) * 0.8); ctx.globalCompositeOperation = 'source-over'; }
  }, true, {
    params: [{ key: 'mode', label: 'Speed', type: 'select', default: 'cycle', options: [['cycle', 'Cruise, then jump to warp'], ['cruise', 'Cruise'], ['warp', 'Always warp']] }],
  });

  // ------------------------------------------------------------- Hologram scan
  def('dim-scan', 'Hologram scan', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const count = Math.max(1, info.count || 1);
    const dur = 2.2;
    const turn = Math.floor(t / dur);
    const mine = p.mode !== 'turns' || (turn % count) === (info.index % count);
    const u = fract(t / dur);
    const hue = neonHue(p.color, t, info.index);
    // wireframe grid left behind by the scan, fading over time
    const grid = Math.max(12, m / 10);
    const reveal = mine ? u : 1;
    const fade = mine ? 1 : Math.max(0, 1 - (((turn - info.index) % count + count) % count) * 0.35 - u * 0.35);
    if (fade > 0.02) {
      ctx.strokeStyle = hsl(hue, 100, 60, 0.35 * fade); ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = grid / 2; x < w; x += grid) { ctx.moveTo(x, 0); ctx.lineTo(x, reveal * h); }
      for (let y = grid / 2; y < reveal * h; y += grid) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      ctx.strokeStyle = hsl(hue, 100, 70, 0.8 * fade); ctx.lineWidth = Math.max(2, m * 0.01);
      ctx.strokeRect(m * 0.01, m * 0.01, w - m * 0.02, Math.max(0, reveal * h - m * 0.02));
    }
    if (!mine) return;
    // the scanning beam
    const y = u * h;
    const g = ctx.createLinearGradient(0, y - h * 0.25, 0, y);
    g.addColorStop(0, hsl(hue, 100, 60, 0)); g.addColorStop(1, hsl(hue, 100, 60, 0.35));
    ctx.fillStyle = g; ctx.fillRect(0, y - h * 0.25, w, h * 0.25);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = hsl(hue, 100, 85); ctx.fillRect(0, y - m * 0.004, w, m * 0.008);
    for (let i = 0; i < 12; i++) glow(ctx, hash(i * 3 + turn) * w, y, m * 0.012, hueHex(hue), 0.8);
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'mode', label: 'Surfaces', type: 'select', default: 'turns', options: [['turns', 'Take turns'], ['together', 'All at once']] },
      { key: 'color', label: 'Color', type: 'select', default: 'cyan', options: neonOpts },
    ],
  });
})();

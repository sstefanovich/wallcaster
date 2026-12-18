'use strict';
// 3D illusions: the classic projection-mapping tricks that make flat surfaces look deep,
// and make boxes look lit, built, filled or traced. Several coordinate across surfaces
// using info.index / info.count (surfaces take turns, or a moving light shades each face).
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { glow, noise, fract, clamp01, ease, hash, hueHex, TAU } = M.fx;
  const G = '3D illusions';

  const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
  const NEON = { rainbow: null, cyan: 190, magenta: 300, gold: 45, red: 0, green: 130 };
  const neonHue = (name, t, k = 0) => (NEON[name] == null ? (t * 40 + k * 60) : NEON[name]);
  const neonOpts = [['rainbow', 'Rainbow'], ['cyan', 'Cyan'], ['magenta', 'Magenta'], ['gold', 'Gold'], ['red', 'Red'], ['green', 'Green']];

  // Perspective into the surface: a point at surface position (X,Y) and depth z∈[0,1]
  // moves toward the vanishing point (vx,vy). back = size of the far end (0..1).
  function persp(w, h, vx, vy, back) {
    const k = 1 / back - 1;
    return (X, Y, z) => { const s = 1 / (1 + z * k); return [vx + (X - vx) * s, vy + (Y - vy) * s]; };
  }
  // Fake head movement so the depth reads (parallax).
  const sway = (t, w, h, amount) => [w / 2 + Math.sin(t * 0.31) * w * 0.07 * amount, h / 2 + Math.sin(t * 0.23 + 1) * h * 0.06 * amount];

  // ------------------------------------------------------------- Hollow room
  def('dim-room', 'Hollow room (wall opens up)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const [vx, vy] = sway(t, w, h, p.motion === 'still' ? 0 : 1);
    const P = persp(w, h, vx, vy, 0.38);
    const quad = (a, b, c, d, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.fill(); };
    const tl = P(0, 0, 1), tr = P(w, 0, 1), br = P(w, h, 1), bl = P(0, h, 1);
    const neon = p.style === 'neon';
    // walls
    quad([0, 0], [w, 0], tr, tl, neon ? '#05040c' : '#3a3f4a');           // ceiling
    quad([0, h], [w, h], br, bl, neon ? '#06050f' : '#5a4632');           // floor
    quad([0, 0], tl, bl, [0, h], neon ? '#040309' : '#4a505c');           // left
    quad([w, 0], tr, br, [w, h], neon ? '#040309' : '#434955');           // right
    quad(tl, tr, br, bl, neon ? '#020206' : '#565c68');                    // back
    // depth shading
    const sh = ctx.createRadialGradient(vx, vy, 0, vx, vy, Math.hypot(w, h) * 0.55);
    sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
    // grid lines
    const hue = neonHue(p.color, t);
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.004);
    ctx.strokeStyle = neon ? hsl(hue, 100, 60, 0.85) : 'rgba(0,0,0,0.35)';
    if (neon) { ctx.shadowColor = hsl(hue, 100, 60); ctx.shadowBlur = 8; }
    const line = (a, b) => { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
    const N = 8;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      line([u * w, h], P(u * w, h, 1)); line([u * w, 0], P(u * w, 0, 1));    // floor/ceiling rails
      line([0, u * h], P(0, u * h, 1)); line([w, u * h], P(w, u * h, 1));    // wall rails
    }
    const zs = 7, scroll = neon && p.motion !== 'still' ? fract(t * 0.25) : 0;
    for (let j = 0; j < zs; j++) {
      const z = (j + scroll) / zs;
      const a = P(0, 0, z), b = P(w, 0, z), c = P(w, h, z), d = P(0, h, z);
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // a glowing orb bouncing around inside the room
    const ox = 0.5 + 0.38 * Math.sin(t * 0.9), oz = 0.5 + 0.42 * Math.sin(t * 0.53 + 1);
    const oy = 1 - Math.abs(Math.sin(t * 1.7)) * 0.7 - 0.08;
    const s = 1 / (1 + oz * (1 / 0.38 - 1));
    const r = Math.min(w, h) * 0.07 * s;
    const [fx, fy] = P(ox * w, h, oz);
    const [bx, by] = P(ox * w, oy * h, oz);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(fx, fy, r * 1.2, r * 0.35, 0, 0, TAU); ctx.fill();          // shadow on floor
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, bx, by, r, neon ? '#ff4fd8' : '#ffd27a', 0.9);
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'style', label: 'Style', type: 'select', default: 'neon', options: [['neon', 'Neon grid'], ['plain', 'Plain room']] },
      { key: 'color', label: 'Neon color', type: 'select', default: 'cyan', options: neonOpts },
      { key: 'motion', label: 'Parallax', type: 'select', default: 'sway', options: [['sway', 'Gentle sway'], ['still', 'Still']] },
    ],
  });

  // ------------------------------------------------------------- Infinite tunnel
  def('dim-tunnel', 'Infinite tunnel', G, (ctx, w, h, t, info) => {
    const p = info.params;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const [vx, vy] = sway(t, w, h, 1.2);
    const P = persp(w, h, vx, vy, 0.04);
    const speed = { slow: 0.15, medium: 0.35, fast: 0.8 }[p.speed] || 0.35;
    const N = 18;
    ctx.globalCompositeOperation = 'lighter';
    for (let j = N - 1; j >= 0; j--) {
      const z = (j + 1 - fract(t * speed * 4)) / N;       // rings fly toward you
      const a = P(0, 0, z), b = P(w, 0, z), c = P(w, h, z), d = P(0, h, z);
      const hue = neonHue(p.color, t, -(j + Math.floor(t * speed * 4)) * 0.4);
      const fade = clamp01((1 - z) * 1.4) * clamp01(z * 8);
      const lw = Math.max(1, Math.min(w, h) * 0.018 * (1 - z));
      for (const [wid, al] of [[lw * 4, 0.12], [lw * 2, 0.25], [lw, 0.9]]) {
        ctx.strokeStyle = hsl(hue, 100, 60, al * fade);
        ctx.lineWidth = wid;
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'color', label: 'Color', type: 'select', default: 'rainbow', options: neonOpts },
      { key: 'speed', label: 'Speed', type: 'select', default: 'medium', options: [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast']] },
    ],
  });

  // ------------------------------------------------------------- Neon edge trace
  function perimeter(w, h, inset, u) {
    const x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset;
    const W = x1 - x0, H = y1 - y0, L = 2 * (W + H);
    let d = fract(u) * L;
    if (d < W) return [x0 + d, y0]; d -= W;
    if (d < H) return [x1, y0 + d]; d -= H;
    if (d < W) return [x1 - d, y1]; d -= W;
    return [x0, y1 - d];
  }
  def('dim-edges', 'Neon edge trace', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const lap = Math.max(0.5, +p.lap || 2);
    const count = Math.max(1, info.count || 1);
    const turn = Math.floor(t / lap);
    const active = p.mode !== 'turns' || ((turn % count) === (info.index % count));
    const u = fract(t / lap);
    const hue = neonHue(p.color, t, info.index);
    const inset = m * 0.03;
    // dim outline always
    ctx.strokeStyle = hsl(hue, 100, 55, 0.18); ctx.lineWidth = Math.max(2, m * 0.012);
    ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    if (!active) return;
    ctx.globalCompositeOperation = 'lighter';
    const comets = p.mode === 'turns' ? 1 : 2;
    for (let c = 0; c < comets; c++) {
      for (let k = 0; k < 40; k++) {
        const [x, y] = perimeter(w, h, inset, u + c / comets - k * 0.006);
        glow(ctx, x, y, m * 0.018 * (1 - k / 45), hueHex(hue), (1 - k / 40) * 0.9, '#ffffff');
      }
    }
    // in turns mode, flash the face as the trace finishes
    if (p.mode === 'turns' && u > 0.9) {
      ctx.fillStyle = hsl(hue, 100, 60, (1 - (u - 0.9) / 0.1) * 0.35);
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'mode', label: 'Surfaces', type: 'select', default: 'turns', options: [['turns', 'Take turns (one after another)'], ['together', 'All at once']] },
      { key: 'color', label: 'Color', type: 'select', default: 'cyan', options: neonOpts },
      { key: 'lap', label: 'Seconds per lap', type: 'number', min: 0.5, max: 10, step: 0.5, default: 2 },
    ],
  });

  // ------------------------------------------------------------- Moving light (shaded box)
  const FACE_N = { front: [0, 0, 1], top: [0, -1, 0.15], left: [-1, 0, 0.25], right: [1, 0, 0.25] };
  def('dim-light', 'Moving light on a box', G, (ctx, w, h, t, info) => {
    const p = info.params;
    let face = p.face;
    if (face === 'auto') face = info.index % 2 ? 'top' : 'front'; // matches the Presents template (front, top, front, top…)
    const n = FACE_N[face] || FACE_N.front;
    const a = t * 0.5;
    const L = [Math.cos(a), -0.55 - 0.35 * Math.sin(a * 0.7), Math.sin(a) * 0.6 + 0.6];
    const len = Math.hypot(...L);
    const diff = Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / (len * Math.hypot(...n)));
    const lum = 0.12 + 0.88 * diff;
    const base = { white: [235, 235, 235], wood: [176, 122, 70], red: [200, 30, 40], blue: [40, 90, 210], gold: [212, 170, 60] }[p.material] || [235, 235, 235];
    // light falls off across the face toward where the light comes from
    const gx = w / 2 + L[0] * w * 0.6, gy = h / 2 + L[1] * h * 0.6;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.hypot(w, h));
    const col = (k) => `rgb(${base.map((c) => Math.round(Math.min(255, c * k))).join(',')})`;
    g.addColorStop(0, col(lum * 1.15)); g.addColorStop(1, col(lum * 0.7));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (p.material === 'wood') { // wood grain
      ctx.strokeStyle = `rgba(60,30,10,${0.25 * lum + 0.1})`;
      ctx.lineWidth = Math.max(1, h * 0.006);
      for (let i = 0; i < 18; i++) {
        const y0 = (i + 0.5) / 18 * h;
        ctx.beginPath();
        for (let x = 0; x <= w; x += w / 24) ctx.lineTo(x, y0 + Math.sin(x / w * 6 + i * 1.3) * h * 0.012 + (noise(x / w * 4 + i) - 0.5) * h * 0.02);
        ctx.stroke();
      }
    }
    // specular glint
    if (diff > 0.7) {
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, gx, gy, Math.min(w, h) * 0.15, '#ffffff', (diff - 0.7) * 1.2);
      ctx.globalCompositeOperation = 'source-over';
    }
    // dark edges make the face read as a solid block
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.02);
    ctx.strokeRect(0, 0, w, h);
  }, true, {
    params: [
      { key: 'face', label: 'This face is the', type: 'select', default: 'auto', options: [['auto', 'Auto (front/top alternate)'], ['front', 'Front'], ['top', 'Top'], ['left', 'Left side'], ['right', 'Right side']] },
      { key: 'material', label: 'Material', type: 'select', default: 'white', options: [['white', 'White'], ['wood', 'Wood'], ['red', 'Red'], ['blue', 'Blue'], ['gold', 'Gold']] },
    ],
  });

  // ------------------------------------------------------------- Build & break
  def('dim-build', 'Build & crumble', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const cycle = 12;
    const stagger = p.sync === 'stagger' ? (info.index / Math.max(1, info.count)) * cycle * 0.5 : 0;
    const c = fract((t + stagger) / cycle) * cycle;  // 0..4 build, 4..8 hold, 8..11 crumble, 11..12 empty
    const rows = Math.max(4, Math.round(h / (m * 0.12)));
    const bh = h / rows;
    const bw = bh * 2;
    const cols = Math.ceil(w / bw) + 1;
    const palette = { brick: ['#a8442a', '#b5502f', '#963b24', '#bf5a36'], ice: ['#bfe8ff', '#9fd6f5', '#d9f2ff', '#8cc9ee'], gold: ['#d4aa3c', '#e8c35a', '#b8902a', '#f0d27a'], neon: null }[p.material];
    for (let r = rows - 1; r >= 0; r--) {
      const off = r % 2 ? -bw / 2 : 0;
      for (let k = 0; k < cols; k++) {
        const id = r * 97 + k;
        const x = k * bw + off, y = r * bh;
        // build: bottom rows first, each brick drops from above
        const start = ((rows - 1 - r) / rows) * 3.2 + hash(id) * 0.5;
        const land = ease((c - start) / 0.6);
        // crumble: falls and spins away
        const fallT = Math.max(0, c - 8 - hash(id * 3) * 1.6 - (r / rows) * 0.6);
        if (land <= 0 || c > 11.5) continue;
        const dy = -(1 - land) * (y + bh * 2) + 0.5 * h * 2.4 * fallT * fallT;
        if (y + dy > h) continue;
        ctx.save();
        ctx.translate(x + bw / 2 + fallT * (hash(id * 5) - 0.5) * w * 0.4, y + bh / 2 + dy);
        ctx.rotate(fallT * (hash(id * 7) - 0.5) * 6);
        if (palette) {
          ctx.fillStyle = palette[id % palette.length];
          ctx.fillRect(-bw / 2 + 1.5, -bh / 2 + 1.5, bw - 3, bh - 3);
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-bw / 2 + 1.5, -bh / 2 + 1.5, bw - 3, bh * 0.18);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-bw / 2 + 1.5, bh / 2 - 1.5 - bh * 0.15, bw - 3, bh * 0.15);
        } else {
          ctx.strokeStyle = hsl(t * 30 + id * 7, 100, 60); ctx.lineWidth = Math.max(1.5, m * 0.006);
          ctx.strokeRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6);
        }
        ctx.restore();
      }
    }
    // dust burst as it collapses
    if (c > 8 && c < 10.5) {
      const u = (c - 8) / 2.5;
      ctx.fillStyle = `rgba(180,160,140,${0.25 * (1 - u)})`;
      for (let i = 0; i < 12; i++) {
        ctx.beginPath(); ctx.arc(hash(i) * w, h - u * h * 0.3 * hash(i * 2), m * 0.08 * (0.5 + u), 0, TAU); ctx.fill();
      }
    }
  }, true, {
    params: [
      { key: 'material', label: 'Blocks', type: 'select', default: 'brick', options: [['brick', 'Brick'], ['ice', 'Ice'], ['gold', 'Gold bars'], ['neon', 'Neon outline']] },
      { key: 'sync', label: 'Surfaces', type: 'select', default: 'stagger', options: [['stagger', 'One after another'], ['sync', 'Together']] },
    ],
  });

  // ------------------------------------------------------------- Liquid fill
  const LIQ = { water: ['#4fc3ff', '#0b5aa8'], lava: ['#ffb020', '#c42a00'], slime: ['#9dff4f', '#1d8a00'], neon: ['#ff6bf0', '#5a1ab8'] };
  def('dim-fill', 'Liquid fills the box', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const cycle = 10;
    const stagger = p.sync === 'stagger' ? (info.index / Math.max(1, info.count)) * cycle * 0.5 : 0;
    const c = fract((t + stagger) / cycle);
    const level = c < 0.45 ? ease(c / 0.45) : c < 0.65 ? 1 : 1 - ease((c - 0.65) / 0.3);
    const top = h * (1 - level * 0.92);
    const [c1, c2] = LIQ[p.liquid] || LIQ.water;
    const g = ctx.createLinearGradient(0, top, 0, h);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, h);
    const slosh = Math.sin(t * 1.3) * h * 0.03 * (c < 0.45 ? 1 : 0.4);
    for (let x = 0; x <= w; x += w / 40) {
      const u = x / w;
      ctx.lineTo(x, top + Math.sin(u * 9 + t * 3) * m * 0.012 + Math.sin(u * 4 - t * 2) * m * 0.01 + (u - 0.5) * slosh);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    // surface highlight line
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1.5, m * 0.006); ctx.stroke();
    // bubbles inside
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const y = h - fract(t * (0.15 + 0.2 * hash(i)) + hash(i * 3)) * h;
      ctx.beginPath(); ctx.arc(hash(i * 7) * w + Math.sin(t * 2 + i) * m * 0.02, y, m * (0.006 + 0.014 * hash(i * 5)), 0, TAU); ctx.stroke();
    }
    ctx.restore();
    if (p.liquid === 'lava' || p.liquid === 'neon') { ctx.globalCompositeOperation = 'lighter'; glow(ctx, w / 2, top, m * 0.25, c1, 0.25); ctx.globalCompositeOperation = 'source-over'; }
  }, true, {
    params: [
      { key: 'liquid', label: 'Liquid', type: 'select', default: 'water', options: [['water', 'Water'], ['lava', 'Lava'], ['slime', 'Slime'], ['neon', 'Neon']] },
      { key: 'sync', label: 'Surfaces', type: 'select', default: 'sync', options: [['sync', 'Together'], ['stagger', 'One after another']] },
    ],
  });

  // ------------------------------------------------------------- Pop-out cubes
  def('dim-cubes', 'Pop-out blocks', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#0a0a0e'; ctx.fillRect(0, 0, w, h);
    const n = { large: 4, medium: 7, small: 11 }[p.size] || 7;
    const cs = m / n;
    const nx = Math.ceil(w / cs), ny = Math.ceil(h / cs);
    const ox = (w - nx * cs) / 2, oy = (h - ny * cs) / 2;
    const [vx, vy] = sway(t, w, h, 0.8);
    const cells = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const wave = p.motion === 'wave'
        ? 0.5 + 0.5 * Math.sin(t * 1.6 - (i + j) * 0.55)
        : Math.pow(noise(t * 0.5 + hash(i * 31 + j * 7) * 50), 2);
      cells.push([i, j, wave]);
    }
    cells.sort((a, b) => a[2] - b[2]);
    const hueBase = p.color === 'mono' ? null : t * 15;
    for (const [i, j, e] of cells) {
      const x0 = ox + i * cs, y0 = oy + j * cs, x1 = x0 + cs, y1 = y0 + cs;
      const k = 1 + e * 0.22; // top face scales away from the vanishing point = comes toward you
      const T = (x, y) => [vx + (x - vx) * k, vy + (y - vy) * k];
      const a = T(x0, y0), b = T(x1, y0), c = T(x1, y1), d = T(x0, y1);
      const base = hueBase == null ? null : hueBase + (i + j) * 12;
      const shade = (l) => (base == null ? `hsl(0,0%,${l}%)` : hsl(base, 70, l));
      const side = (p1, p2, q2, q1, l) => { ctx.fillStyle = shade(l); ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...p2); ctx.lineTo(...q2); ctx.lineTo(...q1); ctx.closePath(); ctx.fill(); };
      if (e > 0.01) {
        side([x0, y0], [x1, y0], b, a, 38); // top side (lit)
        side([x1, y0], [x1, y1], c, b, 22); // right
        side([x0, y1], [x1, y1], c, d, 12); // bottom (shadow)
        side([x0, y0], [x0, y1], d, a, 30); // left
      }
      ctx.fillStyle = shade(45 + e * 25);
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }, true, {
    params: [
      { key: 'motion', label: 'Motion', type: 'select', default: 'wave', options: [['wave', 'Wave'], ['random', 'Random']] },
      { key: 'size', label: 'Block size', type: 'select', default: 'medium', options: [['large', 'Large'], ['medium', 'Medium'], ['small', 'Small']] },
      { key: 'color', label: 'Color', type: 'select', default: 'color', options: [['color', 'Color'], ['mono', 'Grey (looks like stone)']] },
    ],
  });

  // ------------------------------------------------------------- Color cascade across surfaces
  def('dim-cascade', 'Color cascade (face by face)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const count = Math.max(1, info.count || 1);
    const beat = Math.max(0.2, +p.beat || 0.6);
    const step = Math.floor(t / beat);
    const local = fract(t / beat);
    let on;
    if (p.pattern === 'chase') on = (step % count) === (info.index % count);
    else if (p.pattern === 'random') on = hash(step * 13 + info.index * 7) > 0.55;
    else { // fill up one by one, then empty one by one
      const s = step % (count * 2), i = info.index % count;
      on = s < count ? i <= s : i > s - count;
    }
    const hue = p.color === 'rainbow' ? (step * 47 + info.index * 30) : neonHue(p.color, t);
    const a = on ? 1 - 0.5 * local : 0.04;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = hsl(hue, 100, 55, a);
    ctx.fillRect(0, 0, w, h);
    if (on) {
      const m = Math.min(w, h);
      ctx.strokeStyle = hsl(hue, 100, 85, 1); ctx.lineWidth = Math.max(2, m * 0.02);
      ctx.strokeRect(m * 0.01, m * 0.01, w - m * 0.02, h - m * 0.02);
    }
  }, true, {
    params: [
      { key: 'pattern', label: 'Pattern', type: 'select', default: 'chase', options: [['chase', 'Chase (one at a time)'], ['fill', 'Fill up & empty'], ['random', 'Random flashes']] },
      { key: 'color', label: 'Color', type: 'select', default: 'rainbow', options: neonOpts },
      { key: 'beat', label: 'Seconds per step', type: 'number', min: 0.2, max: 5, step: 0.1, default: 0.6 },
    ],
  });
})();

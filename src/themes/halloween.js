'use strict';
// Halloween: jack-o'-lantern (great on a box face), spooky night, ghosts, eyes in the dark.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { cached, glow, noise, fract, ease, hash, TAU, BG_PARAM, background } = M.fx;
  const G = 'Halloween';

  const flicker = (t, seed = 0) => 0.72 + 0.28 * noise(t * 7 + seed) * (0.7 + 0.3 * noise(t * 23 + seed * 3));

  // ------------------------------------------------------------- Jack-o'-lantern
  function pumpkinBody(g, w, h) {
    const R = Math.min(w * 0.42, h * 0.4), cx = w / 2, cy = h * 0.56;
    // stem
    g.fillStyle = '#3f5a1c';
    g.beginPath();
    g.moveTo(cx - R * 0.08, cy - R * 0.78); g.quadraticCurveTo(cx - R * 0.02, cy - R * 1.05, cx + R * 0.14, cy - R * 1.12);
    g.lineTo(cx + R * 0.18, cy - R * 1.02); g.quadraticCurveTo(cx + R * 0.08, cy - R * 0.95, cx + R * 0.1, cy - R * 0.78);
    g.closePath(); g.fill();
    // lobes, outer ones first and darker
    [[-0.55, 0.5, '#b8400a'], [0.55, 0.5, '#b8400a'], [-0.28, 0.55, '#d9530f'], [0.28, 0.55, '#d9530f'], [0, 0.55, '#f06a14']].forEach(([dx, rx, col]) => {
      const gr = g.createRadialGradient(cx + dx * R - R * 0.1, cy - R * 0.3, R * 0.05, cx + dx * R, cy, R * 0.95);
      gr.addColorStop(0, '#ffb066'); gr.addColorStop(0.35, col); gr.addColorStop(1, '#5a1c02');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(cx + dx * R, cy, R * rx, R * 0.85, 0, 0, TAU); g.fill();
    });
    return { R, cx, cy };
  }

  function facePath(g, cx, cy, R, face) {
    g.beginPath();
    const tri = (x1, y1, x2, y2, x3, y3) => { g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.closePath(); };
    if (face === 'scary') {
      tri(cx - R * 0.55, cy - R * 0.38, cx - R * 0.12, cy - R * 0.12, cx - R * 0.45, cy - R * 0.02);
      tri(cx + R * 0.55, cy - R * 0.38, cx + R * 0.12, cy - R * 0.12, cx + R * 0.45, cy - R * 0.02);
      tri(cx, cy - R * 0.02, cx - R * 0.08, cy + R * 0.12, cx + R * 0.08, cy + R * 0.12);
      g.moveTo(cx - R * 0.62, cy + R * 0.18);
      const n = 7;
      for (let i = 1; i <= n; i++) {
        const x = cx - R * 0.62 + i * (R * 1.24 / n);
        g.lineTo(x - R * 0.09, cy + R * (i % 2 ? 0.36 : 0.26));
        g.lineTo(x, cy + R * 0.18 + (i === n ? 0 : R * 0.02));
      }
      g.quadraticCurveTo(cx, cy + R * 0.85, cx - R * 0.62, cy + R * 0.18);
      g.closePath();
    } else {
      const happy = face === 'happy';
      tri(cx - R * 0.42, cy - R * 0.4, cx - R * 0.6, cy - R * 0.05, cx - R * 0.2, cy - R * 0.05);
      tri(cx + R * 0.42, cy - R * 0.4, cx + R * 0.6, cy - R * 0.05, cx + R * 0.2, cy - R * 0.05);
      tri(cx, cy + R * 0.0, cx - R * 0.09, cy + R * 0.15, cx + R * 0.09, cy + R * 0.15);
      g.moveTo(cx - R * 0.6, cy + R * 0.22);
      g.quadraticCurveTo(cx, cy + R * (happy ? 0.95 : 0.78), cx + R * 0.6, cy + R * 0.22);
      g.quadraticCurveTo(cx, cy + R * (happy ? 0.5 : 0.42), cx - R * 0.6, cy + R * 0.22);
      g.closePath();
    }
  }

  def('hw-pumpkin', "Jack-o'-lantern", G, (ctx, w, h, t, info) => {
    const p = info.params;
    const base = cached('pumpkin', w, h, (g) => pumpkinBody(g, w, h));
    background(ctx, w, h, p);
    ctx.drawImage(base, 0, 0);
    const R = Math.min(w * 0.42, h * 0.4), cx = w / 2, cy = h * 0.56;
    const f = flicker(t, info.index * 5);
    // warm light spilling over the pumpkin skin
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, cx, cy + R * 0.1, R * 0.3, '#ff8a00', 0.12 * f);
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.shadowColor = '#ffae00';
    ctx.shadowBlur = R * 0.12 * f;
    facePath(ctx, cx, cy, R, p.face);
    ctx.strokeStyle = '#3a1000'; ctx.lineWidth = R * 0.05; ctx.lineJoin = 'round'; ctx.stroke(); // carved rim
    const gr = ctx.createRadialGradient(cx, cy + R * 0.1, R * 0.05, cx, cy + R * 0.1, R * 0.8);
    gr.addColorStop(0, `rgb(255,255,${Math.round(200 * f)})`);
    gr.addColorStop(0.5, `rgb(255,${Math.round(215 * f)},40)`);
    gr.addColorStop(1, `rgb(255,${Math.round(140 * f)},0)`);
    ctx.fillStyle = gr;
    facePath(ctx, cx, cy, R, p.face);
    ctx.fill();
    ctx.restore();
    if (p.face === 'classic') { // two teeth
      ctx.fillStyle = '#e8600f';
      ctx.fillRect(cx - R * 0.22, cy + R * 0.3, R * 0.12, R * 0.1);
      ctx.fillRect(cx + R * 0.1, cy + R * 0.3, R * 0.12, R * 0.1);
    }
  }, true, {
    params: [{ key: 'face', label: 'Face', type: 'select', default: 'classic', options: [['classic', 'Classic'], ['happy', 'Happy'], ['scary', 'Scary']] }, BG_PARAM],
  });

  // ------------------------------------------------------------- Spooky night
  function bareTree(g, x, y, len, ang, depth, seed) {
    if (depth <= 0 || len < 2) return;
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    g.lineWidth = Math.max(1, depth * depth * 0.45);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    const n = depth > 5 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const s = seed * 7 + k * 13 + depth;
      bareTree(g, x2, y2, len * (0.62 + 0.18 * hash(s)), ang + (hash(s + 1) - 0.5) * 1.3 + (k - (n - 1) / 2) * 0.35, depth - 1, s);
    }
  }

  function bat(ctx, x, y, s, flap) {
    const wy = Math.sin(flap) * s * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (const d of [-1, 1]) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + d * s * 0.5, y - s * 0.3 + wy, x + d * s * 1.1, y - s * 0.1 + wy);
      ctx.quadraticCurveTo(x + d * s * 0.85, y + s * 0.05 + wy * 0.5, x + d * s * 0.75, y + s * 0.2 + wy * 0.3);
      ctx.quadraticCurveTo(x + d * s * 0.5, y + s * 0.05, x + d * s * 0.35, y + s * 0.2);
      ctx.quadraticCurveTo(x + d * s * 0.2, y + s * 0.05, x, y + s * 0.15);
    }
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.05, s * 0.12, s * 0.2, 0, 0, TAU); ctx.fill();
  }

  def('hw-night', 'Spooky night', G, (ctx, w, h, t) => {
    const m = Math.min(w, h);
    const base = cached('hw-night', w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#05010d'); sky.addColorStop(0.7, '#2a0d3d'); sky.addColorStop(1, '#3d1a12');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      const mx = w * 0.7, my = h * 0.3, mr = m * 0.2;
      const halo = g.createRadialGradient(mx, my, mr, mx, my, mr * 3);
      halo.addColorStop(0, 'rgba(255,200,120,0.35)'); halo.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = halo; g.fillRect(0, 0, w, h);
      const mg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
      mg.addColorStop(0, '#fff1c4'); mg.addColorStop(1, '#f0a850');
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      g.fillStyle = '#000';
      g.beginPath(); g.moveTo(0, h);
      for (let i = 0; i <= 30; i++) g.lineTo(i / 30 * w, h * (0.86 - 0.04 * Math.sin(i * 0.5) - 0.02 * Math.sin(i * 1.7)));
      g.lineTo(w, h); g.closePath(); g.fill();
      g.strokeStyle = '#000'; g.lineCap = 'round';
      bareTree(g, w * 0.18, h * 0.88, h * 0.22, -Math.PI / 2 - 0.05, 8, 3);
      // gravestones
      [[0.45, 0.07], [0.55, 0.055], [0.85, 0.065]].forEach(([fx, s]) => {
        const x = w * fx, y = h * 0.87, sw = m * s, sh = m * s * 1.4;
        g.beginPath(); g.moveTo(x - sw / 2, y); g.lineTo(x - sw / 2, y - sh + sw / 2);
        g.arc(x, y - sh + sw / 2, sw / 2, Math.PI, 0); g.lineTo(x + sw / 2, y); g.closePath(); g.fill();
      });
    });
    ctx.drawImage(base, 0, 0);
    // bats crossing
    ctx.fillStyle = '#050208';
    for (let i = 0; i < 7; i++) {
      const period = 7 + hash(i * 3.1) * 6;
      const u = fract(t / period + hash(i * 7.7));
      const x = (-0.1 + u * 1.2) * w * (i % 2 ? 1 : -1) + (i % 2 ? 0 : w);
      const y = h * (0.15 + 0.4 * hash(i * 2.2)) + Math.sin(t * 2 + i) * h * 0.04;
      bat(ctx, x, y, m * (0.03 + 0.03 * hash(i * 5.5)), t * 14 + i);
    }
    // drifting fog
    for (let i = 0; i < 6; i++) {
      const x = fract(t * 0.02 * (1 + i * 0.3) + hash(i)) * (w * 1.6) - w * 0.3;
      const y = h * (0.82 + 0.08 * hash(i * 4.4));
      const r = m * (0.35 + 0.2 * hash(i * 9.9));
      const fg = ctx.createRadialGradient(x, y, 0, x, y, r);
      fg.addColorStop(0, 'rgba(200,190,230,0.16)'); fg.addColorStop(1, 'rgba(200,190,230,0)');
      ctx.fillStyle = fg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, true);

  // ------------------------------------------------------------- Ghosts
  def('hw-ghosts', 'Floating ghosts', G, (ctx, w, h, t, info) => {
    const m = Math.min(w, h);
    background(ctx, w, h, info.params);
    for (let i = 0; i < 4; i++) {
      const cycle = 9 + hash(i * 1.7) * 5;
      const u = fract(t / cycle + hash(i * 3.3));
      const a = Math.sin(u * Math.PI); // fade in and out
      const s = m * (0.22 + 0.12 * hash(i * 6.1));
      const x = w * (0.15 + 0.7 * hash(i * 2.9)) + Math.sin(t * 0.6 + i) * w * 0.08;
      const y = h * (0.35 + 0.3 * hash(i * 8.1)) + Math.sin(t * 1.3 + i * 2) * s * 0.15 - u * h * 0.1;
      ctx.save();
      ctx.globalAlpha = 0.85 * a;
      ctx.shadowColor = '#bfe6ff'; ctx.shadowBlur = s * 0.35;
      ctx.fillStyle = '#eef6ff';
      ctx.beginPath();
      ctx.moveTo(x - s * 0.4, y + s * 0.45);
      ctx.lineTo(x - s * 0.4, y - s * 0.1);
      ctx.arc(x, y - s * 0.1, s * 0.4, Math.PI, 0);
      ctx.lineTo(x + s * 0.4, y + s * 0.45);
      const waves = 4;
      for (let k = waves; k > 0; k--) {
        const x1 = x - s * 0.4 + (k - 0.5) * s * 0.8 / waves;
        const x2 = x - s * 0.4 + (k - 1) * s * 0.8 / waves;
        ctx.quadraticCurveTo(x1, y + s * (0.3 + 0.12 * Math.sin(t * 5 + k + i)), x2, y + s * 0.45);
      }
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0a0a14';
      ctx.beginPath(); ctx.ellipse(x - s * 0.14, y - s * 0.12, s * 0.06, s * 0.1, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + s * 0.14, y - s * 0.12, s * 0.06, s * 0.1, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y + s * 0.08, s * 0.07, s * 0.1, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }, true, { params: [BG_PARAM] });

  // ------------------------------------------------------------- Eyes in the dark
  def('hw-eyes', 'Eyes in the dark', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    background(ctx, w, h, p);
    const colors = { yellow: ['#ffe14d', '#ff9d00'], red: ['#ff4d4d', '#a30000'], green: ['#8dff4d', '#1d9a00'] };
    const pairs = { few: 3, some: 6, many: 11 }[p.amount] || 6;
    for (let i = 0; i < pairs; i++) {
      const cycle = 6 + hash(i * 4.2) * 6;
      const k = Math.floor(t / cycle + hash(i * 1.1));
      const u = fract(t / cycle + hash(i * 1.1));
      const vis = ease(u / 0.15) * ease((1 - u) / 0.15); // fade in/out at each new position
      if (vis <= 0.01) continue;
      const x = w * (0.1 + 0.8 * hash(i * 9.3 + k * 1.7));
      const y = h * (0.12 + 0.76 * hash(i * 5.1 + k * 2.3));
      const s = m * (0.04 + 0.05 * hash(i * 3.7 + k));
      const blink = fract(t * 0.35 + hash(i * 6.6));
      const open = blink < 0.04 ? Math.abs(blink - 0.02) / 0.02 : 1;
      const [c1, c2] = colors[p.color === 'mixed' ? ['yellow', 'red', 'green'][i % 3] : p.color] || colors.yellow;
      const look = (noise(t * 0.4 + i * 10) - 0.5) * s * 0.25;
      for (const d of [-1, 1]) {
        const ex = x + d * s * 0.75;
        ctx.save();
        ctx.globalAlpha = vis;
        ctx.translate(ex, y);
        ctx.scale(1, Math.max(0.05, open));
        ctx.shadowColor = c1; ctx.shadowBlur = s * 0.8;
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.5);
        gr.addColorStop(0, c1); gr.addColorStop(1, c2);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(-s * 0.5, 0);
        ctx.quadraticCurveTo(0, -s * 0.45, s * 0.5, d * s * 0.06); // slight slant: a sly look
        ctx.quadraticCurveTo(0, s * 0.32, -s * 0.5, 0);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(look, 0, s * 0.06, s * 0.2, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }, true, {
    params: [
      { key: 'color', label: 'Eye color', type: 'select', default: 'mixed', options: [['mixed', 'Mixed'], ['yellow', 'Yellow'], ['red', 'Red'], ['green', 'Green']] },
      { key: 'amount', label: 'How many', type: 'select', default: 'some', options: [['few', 'A few'], ['some', 'Some'], ['many', 'Lots']] },
      BG_PARAM,
    ],
  });
})();

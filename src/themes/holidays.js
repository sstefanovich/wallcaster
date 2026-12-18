'use strict';
// Other holidays: fireworks (New Year / July 4th), Valentine hearts, Hanukkah menorah, autumn leaves.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { glow, noise, fract, heart, hash, TAU, BG_PARAM, background } = M.fx;
  const G = 'Holidays';

  // ------------------------------------------------------------- Fireworks
  const FW = {
    mixed: ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#bf5af2', '#ff9f0a', '#ffffff'],
    usa: ['#ff2a2a', '#ffffff', '#2a5bff'],
    gold: ['#ffd34d', '#ffb020', '#fff3b0'],
    pastel: ['#ff9ecf', '#9ed8ff', '#c9a6ff', '#a6ffcf'],
  };
  def('hol-fireworks', 'Fireworks', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    background(ctx, w, h, p);
    const pal = FW[p.colors] || FW.mixed;
    const every = { calm: 1.4, lively: 0.8, finale: 0.35 }[p.pace] || 0.8;
    const rise = 1.1, burst = 2.4;
    ctx.globalCompositeOperation = 'lighter';
    const k1 = Math.floor(t / every);
    for (let k = k1 - Math.ceil((rise + burst) / every); k <= k1; k++) {
      const local = t - k * every;
      if (local < 0) continue;
      const x0 = w * (0.12 + 0.76 * hash(k * 3.3));
      const peak = h * (0.15 + 0.35 * hash(k * 5.1));
      const col = pal[Math.floor(hash(k * 7.7) * pal.length)];
      const col2 = pal[Math.floor(hash(k * 9.1) * pal.length)];
      if (local < rise) {
        const u = local / rise;
        const y = h - (h - peak) * (1 - (1 - u) * (1 - u));
        for (let s = 0; s < 6; s++) glow(ctx, x0, y + s * m * 0.012, m * 0.006 * (1 - s / 7), '#ffd9a0', 0.9 - s * 0.14);
        continue;
      }
      const pt = local - rise;
      if (pt > burst) continue;
      const n = 70;
      const speed = m * (0.3 + 0.2 * hash(k * 2.2));
      const fade = 1 - pt / burst;
      const ring = hash(k * 4.4) > 0.6;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + hash(k + i) * 0.1;
        const v = speed * (ring ? 1 : 0.4 + 0.6 * hash(k * 13 + i));
        const drag = 1 - Math.exp(-pt * 1.8);
        const x = x0 + Math.cos(a) * v * drag / 1.8;
        const y = peak + Math.sin(a) * v * drag / 1.8 + 0.5 * m * 0.12 * pt * pt;
        const tw = 0.6 + 0.4 * Math.sin(t * 30 + i);
        glow(ctx, x, y, m * 0.006 * (0.5 + fade), i % 2 ? col : col2, fade * tw);
      }
      if (pt < 0.15) glow(ctx, x0, peak, m * 0.08 * (1 - pt / 0.15), '#ffffff', 0.8);
    }
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'colors', label: 'Colors', type: 'select', default: 'mixed', options: [['mixed', 'Mixed'], ['usa', 'Red, white & blue'], ['gold', 'Gold (New Year)'], ['pastel', 'Pastel']] },
      { key: 'pace', label: 'Pace', type: 'select', default: 'lively', options: [['calm', 'Calm'], ['lively', 'Lively'], ['finale', 'Grand finale']] },
      BG_PARAM,
    ],
  });

  // ------------------------------------------------------------- Valentine hearts
  def('hol-hearts', 'Floating hearts', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    if (p.background === 'red') {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, '#5a0a1e'); g.addColorStop(1, '#1a0008');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else if (p.background !== 'clear') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }
    const cols = ['#ff2d55', '#ff6b8b', '#ff9ecf', '#e0003c', '#ffffff'];
    const n = 28;
    for (let i = 0; i < n; i++) {
      const z = 0.3 + 0.7 * hash(i * 2.7);
      const s = m * 0.1 * z + m * 0.02;
      const speed = (0.05 + 0.08 * z) * m / h;
      const y = h + s - fract(t * speed + hash(i * 5.3)) * (h + 2 * s);
      const x = hash(i * 8.8) * w + Math.sin(t * (0.6 + hash(i)) + i) * m * 0.05;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * z;
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t + i) * 0.25);
      const beat = 1 + 0.08 * Math.max(0, Math.sin(t * 6 + i));
      ctx.scale(beat, beat);
      ctx.shadowColor = '#ff2d55'; ctx.shadowBlur = s * 0.4;
      ctx.fillStyle = cols[i % cols.length];
      heart(ctx, 0, 0, s);
      ctx.fill();
      ctx.restore();
    }
  }, true, {
    params: [{ key: 'background', label: 'Background', type: 'select', default: 'black', options: [['black', 'Black'], ['red', 'Deep red'], ['clear', 'See-through (over another scene)']] }],
  });

  // ------------------------------------------------------------- Hanukkah menorah
  def('hol-menorah', 'Menorah', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const nights = Math.max(0, Math.min(8, Math.round(+p.night || 8)));
    const cx = w / 2, baseY = h * 0.9;
    const span = Math.min(w * 0.86, h * 1.3);
    const step = span / 8;
    const armY = h * 0.52;
    const gold = ctx.createLinearGradient(0, armY, 0, baseY);
    gold.addColorStop(0, '#ffe58a'); gold.addColorStop(1, '#b8860b');
    ctx.strokeStyle = gold; ctx.fillStyle = gold; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, m * 0.018);
    for (let k = 1; k <= 4; k++) { // nested arms
      ctx.beginPath(); ctx.arc(cx, armY, step * k, 0, Math.PI); ctx.stroke();
    }
    ctx.lineWidth = Math.max(3, m * 0.03);
    ctx.beginPath(); ctx.moveTo(cx, armY - h * 0.06); ctx.lineTo(cx, baseY - m * 0.04); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, baseY - m * 0.02, step * 1.4, m * 0.035, 0, 0, TAU); ctx.fill();
    // 9 candles: index 0..8 left→right, shamash (4) in the middle and higher
    const candleH = h * 0.16, candleW = Math.max(3, step * 0.22);
    for (let i = 0; i < 9; i++) {
      const sham = i === 4;
      const x = cx + (i - 4) * step;
      const top = (sham ? armY - h * 0.06 : armY) - candleH;
      ctx.fillStyle = gold; ctx.fillRect(x - candleW, (sham ? armY - h * 0.06 : armY) - m * 0.01, candleW * 2, m * 0.02);
      const cg = ctx.createLinearGradient(x - candleW / 2, 0, x + candleW / 2, 0);
      cg.addColorStop(0, '#2a5bd7'); cg.addColorStop(0.5, '#9cc0ff'); cg.addColorStop(1, '#2a5bd7');
      ctx.fillStyle = sham ? '#f2f2f2' : cg;
      ctx.fillRect(x - candleW / 2, top, candleW, candleH);
      // lit: shamash plus the rightmost `nights` candles (one more is added each night)
      // night order right→left: i=8 is night 1 … i=5 night 4, i=3 night 5 … i=0 night 8
      const lit = sham || (i > 4 ? 9 - i : 8 - i) <= nights;
      if (!lit) continue;
      const f = 0.75 + 0.25 * noise(t * 9 + i * 3);
      const fx = x + (noise(t * 3 + i) - 0.5) * candleW * 0.4;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, fx, top - candleH * 0.18, m * 0.03 * f, '#ffae00', 0.9);
      ctx.globalCompositeOperation = 'source-over';
      const fh = candleH * 0.32 * f;
      const fg = ctx.createLinearGradient(0, top - fh, 0, top);
      fg.addColorStop(0, '#fff7d6'); fg.addColorStop(0.6, '#ffc233'); fg.addColorStop(1, '#ff7a00');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx, top - fh);
      ctx.quadraticCurveTo(fx + candleW * 0.55, top - fh * 0.35, fx, top);
      ctx.quadraticCurveTo(fx - candleW * 0.55, top - fh * 0.35, fx, top - fh);
      ctx.fill();
    }
  }, true, {
    params: [{ key: 'night', label: 'Night (candles lit)', type: 'number', min: 1, max: 8, step: 1, default: 8 }],
  });

  // ------------------------------------------------------------- Autumn leaves
  function leaf(g, s) {
    g.beginPath();
    g.moveTo(0, -s * 0.5);
    g.bezierCurveTo(s * 0.35, -s * 0.35, s * 0.35, s * 0.2, 0, s * 0.45);
    g.bezierCurveTo(-s * 0.35, s * 0.2, -s * 0.35, -s * 0.35, 0, -s * 0.5);
    g.fill();
    g.strokeStyle = 'rgba(60,20,0,0.6)'; g.lineWidth = Math.max(1, s * 0.04);
    g.beginPath(); g.moveTo(0, -s * 0.45); g.lineTo(0, s * 0.62); g.stroke();
  }
  def('hol-leaves', 'Falling leaves', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    background(ctx, w, h, p);
    const cols = ['#e2531b', '#f2a531', '#b8341b', '#d98a1e', '#8c4a1a', '#f7c548'];
    const n = { light: 18, medium: 35, heavy: 70 }[p.amount] || 35;
    for (let i = 0; i < n; i++) {
      const z = 0.35 + 0.65 * hash(i * 3.9);
      const s = m * 0.09 * z;
      const speed = (0.06 + 0.06 * z) * m / h;
      const y = fract(t * speed + hash(i * 2.1)) * (h + 2 * s) - s;
      const x = hash(i * 6.3) * w + Math.sin(t * (0.7 + hash(i)) + i) * m * 0.08;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (hash(i * 4.4) - 0.5) * 2 + i);
      ctx.scale(Math.cos(t * (1 + hash(i * 8.1) * 2) + i), 1); // tumbling in 3D
      ctx.globalAlpha = 0.55 + 0.45 * z;
      ctx.fillStyle = cols[i % cols.length];
      leaf(ctx, s);
      ctx.restore();
    }
  }, true, {
    params: [{ key: 'amount', label: 'Leaves', type: 'select', default: 'medium', options: [['light', 'A few'], ['medium', 'Some'], ['heavy', 'Lots']] }, BG_PARAM],
  });
})();

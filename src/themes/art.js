'use strict';
// Art: animated homages to public-domain painters. Each is drawn from scratch (no images are copied)
// and can wear a gilded frame so a surface hangs on the wall like a painting.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { cached, glow, noise, fract, ease, hash, TAU } = M.fx;
  const G = 'Art';

  const FRAME_PARAM = { key: 'frame', label: 'Picture frame', type: 'select', default: 'none', options: [['none', 'None'], ['gold', 'Gilded gold'], ['black', 'Black gallery'], ['wood', 'Wood']] };
  function frame(ctx, w, h, p) {
    if (!p.frame || p.frame === 'none') return;
    ctx.drawImage(cached(`frame|${p.frame}`, w, h, (g) => {
      const b = Math.min(w, h) * 0.07;
      const cols = { gold: ['#f7d774', '#a8741c', '#5c3a08'], black: ['#3a3a3a', '#111', '#000'], wood: ['#a0703f', '#6b4423', '#3b230f'] }[p.frame];
      const side = (pts, a, z) => {
        const gr = g.createLinearGradient(a[0], a[1], z[0], z[1]);
        gr.addColorStop(0, cols[2]); gr.addColorStop(0.35, cols[0]); gr.addColorStop(0.6, cols[1]); gr.addColorStop(1, cols[2]);
        g.fillStyle = gr; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fill();
      };
      side([[0, 0], [w, 0], [w - b, b], [b, b]], [0, 0], [0, b]);
      side([[0, h], [w, h], [w - b, h - b], [b, h - b]], [0, h], [0, h - b]);
      side([[0, 0], [b, b], [b, h - b], [0, h]], [0, 0], [b, 0]);
      side([[w, 0], [w - b, b], [w - b, h - b], [w, h]], [w, 0], [w - b, 0]);
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = Math.max(1, b * 0.06);
      g.strokeRect(b, b, w - 2 * b, h - 2 * b);
      if (p.frame === 'gold') { // ornament beads along the inner lip
        g.fillStyle = 'rgba(255,240,180,0.7)';
        const n = Math.round((w + h) / (b * 0.5));
        for (let i = 0; i < n; i++) {
          const u = i / n * 2 * (w + h - 4 * b);
          let x, y; const W = w - 2.6 * b, H = h - 2.6 * b;
          if (u < W) { x = 1.3 * b + u; y = 1.3 * b - b * 0.2; } else if (u < W + H) { x = w - 1.3 * b + b * 0.2; y = 1.3 * b + u - W; } else if (u < 2 * W + H) { x = w - 1.3 * b - (u - W - H); y = h - 1.3 * b + b * 0.2; } else { x = 1.3 * b - b * 0.2; y = h - 1.3 * b - (u - 2 * W - H); }
          g.beginPath(); g.arc(x, y, b * 0.07, 0, TAU); g.fill();
        }
      }
    }), 0, 0);
  }
  // brush dab: a short, slightly curved, tapered stroke
  function dab(g, x, y, len, wid, ang, color) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = color;
    g.beginPath(); g.ellipse(0, 0, len / 2, wid / 2, 0, 0, TAU); g.fill();
    g.restore();
  }

  // ------------------------------------------------------------- Monet: water lilies
  const MONET_LIGHT = {
    morning: ['#7fa6c9', '#a9c7d8', '#6f8fb5', '#c9d6e3', '#8bb1a6', '#d8c7e0'],
    noon: ['#3f7fa8', '#5fa1b8', '#2f6d8e', '#9fd0d8', '#4f9a7a', '#c9e3e8'],
    sunset: ['#7a5a8e', '#d98c6a', '#5a4a7a', '#f2b880', '#6a7a8e', '#e8a0a0'],
  };
  def('art-monet', 'Water lilies (after Monet)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const pal = MONET_LIGHT[p.light] || MONET_LIGHT.morning;
    ctx.drawImage(cached(`monet|${p.light}`, w, h, (g) => {
      g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
      const n = Math.round(w * h / 90);
      for (let i = 0; i < n; i++) {
        const y = hash(i * 1.3) * h;
        dab(g, hash(i * 2.7) * w, y, m * (0.03 + 0.04 * hash(i * 5.1)), m * 0.008, (hash(i * 3.3) - 0.5) * 0.3, pal[1 + Math.floor(hash(i * 7.7) * 5)] + 'aa');
      }
      // vertical reflections of trees/willows
      for (let i = 0; i < 40; i++) {
        const x = hash(i * 9.1) * w;
        for (let k = 0; k < 18; k++) dab(g, x + (hash(i + k) - 0.5) * m * 0.03, hash(i * 3 + k * 7) * h, m * 0.05, m * 0.01, Math.PI / 2, (i % 2 ? '#3d6b4e' : '#5a4a7a') + '55');
      }
    }), 0, 0);
    // shimmer: light dabs that come and go on the water
    for (let i = 0; i < 90; i++) {
      const a = Math.max(0, Math.sin(t * (0.6 + hash(i) * 0.8) + i * 2.1));
      if (a < 0.2) continue;
      ctx.globalAlpha = a * 0.6;
      dab(ctx, hash(i * 4.4) * w + Math.sin(t * 0.3 + i) * m * 0.01, hash(i * 6.6) * h, m * 0.05, m * 0.007, 0.05, pal[5]);
    }
    ctx.globalAlpha = 1;
    // lily pads drifting, with flowers
    for (let i = 0; i < 14; i++) {
      const x = fract(hash(i * 3.1) + t * 0.004 * (0.5 + hash(i))) * (w + m * 0.4) - m * 0.2;
      const y = h * (0.1 + 0.85 * hash(i * 5.9));
      const s = m * (0.06 + 0.06 * hash(i * 8.3)) * (0.6 + 0.6 * (y / h)); // farther pads are smaller
      const notch = hash(i * 2.2) * TAU;
      ctx.fillStyle = ['#4f7f3a', '#6f9a45', '#3f6b40'][i % 3];
      ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.45, 0, notch + 0.3, notch + TAU - 0.3); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
      for (let k = 0; k < 6; k++) dab(ctx, x + (hash(i * 9 + k) - 0.5) * s * 1.3, y + (hash(i * 7 + k) - 0.5) * s * 0.5, s * 0.4, s * 0.08, 0, k % 2 ? '#8fbf5a' : '#2f5a30');
      if (hash(i * 11) > 0.5) {
        const fc = hash(i * 13) > 0.5 ? '#f5b5c8' : '#fff4f0';
        for (let k = 0; k < 7; k++) dab(ctx, x + Math.cos(k) * s * 0.12, y - s * 0.12 + Math.sin(k) * s * 0.05, s * 0.28, s * 0.1, k * 0.45, fc);
        dab(ctx, x, y - s * 0.12, s * 0.1, s * 0.08, 0, '#f2d24d');
      }
    }
    frame(ctx, w, h, p);
  }, true, {
    params: [{ key: 'light', label: 'Time of day', type: 'select', default: 'morning', options: [['morning', 'Misty morning'], ['noon', 'Bright noon'], ['sunset', 'Sunset']] }, FRAME_PARAM],
  });

  // ------------------------------------------------------------- Van Gogh: starry night
  def('art-vangogh', 'Swirling starry night (after Van Gogh)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const skyH = h * 0.72;
    ctx.fillStyle = '#1b2f6b'; ctx.fillRect(0, 0, w, h);
    const vort = [[0.45, 0.32, 0.22, 1], [0.7, 0.25, 0.12, -1], [0.22, 0.2, 0.1, 1]];
    const stars = [[0.1, 0.12], [0.3, 0.1], [0.55, 0.12], [0.62, 0.45], [0.38, 0.5], [0.08, 0.42], [0.9, 0.42]];
    const angle = (x, y) => { // flow direction: gentle rightward drift + swirls
      const u = x / w, v = y / skyH;
      let a = Math.sin(u * 5 + v * 3) * 0.35;
      for (const [cx, cy, r, dir] of vort) {
        const dx = u - cx, dy = (v - cy) * skyH / w, d = Math.hypot(dx, dy);
        const k = Math.exp(-Math.pow(d / r, 2) * 1.5);
        a = a * (1 - k) + (Math.atan2(dy, dx) + dir * Math.PI / 2 + t * 0.15 * dir) * k;
      }
      return a;
    };
    const n = Math.min(2200, Math.round(w * skyH / 260));
    const cols = ['#2d4a9e', '#4a6fc0', '#7fa3e0', '#a9c8f0', '#e8e8c0', '#1b2f6b', '#3b5fae'];
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x0 = hash(i * 1.7) * w, y0 = hash(i * 3.9) * skyH;
      const a = angle(x0, y0);
      const drift = Math.sin(t * 0.8 + i) * m * 0.006;
      const x = x0 + Math.cos(a) * drift, y = y0 + Math.sin(a) * drift;
      const len = m * (0.02 + 0.025 * hash(i * 5.3));
      // near stars, strokes turn yellow
      let col = cols[Math.floor(hash(i * 7.1) * cols.length)];
      for (const [sx, sy] of stars) if (Math.hypot(x / w - sx, (y - sy * h) / w) < 0.05) col = hash(i) > 0.4 ? '#f2e27a' : '#fff6c0';
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, m * 0.007);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * len / 2, y - Math.sin(a) * len / 2); ctx.lineTo(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2); ctx.stroke();
    }
    // stars and moon with ringed halos
    const halo = (x, y, r, c) => {
      ctx.lineWidth = Math.max(1.5, m * 0.006);
      for (let k = 3; k >= 1; k--) {
        ctx.strokeStyle = k === 1 ? '#fff8c8' : c; ctx.globalAlpha = 0.4 + 0.2 * Math.sin(t * 2 + x);
        ctx.beginPath(); ctx.arc(x, y, r * (1 + k * 0.6), 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    };
    stars.forEach(([sx, sy], i) => halo(sx * w, sy * h, m * (0.012 + 0.008 * hash(i)) * (1 + 0.1 * Math.sin(t * 3 + i)), '#d8c860'));
    const mx = w * 0.88, my = h * 0.13, mr = m * 0.06;
    halo(mx, my, mr, '#e8c860');
    ctx.fillStyle = '#1b2f6b'; ctx.beginPath(); ctx.arc(mx + mr * 0.45, my - mr * 0.25, mr * 0.85, 0, TAU); ctx.fill(); // crescent
    // village and hills (static)
    ctx.drawImage(cached('vg-village', w, h, (g) => {
      g.fillStyle = '#1e2f4f';
      g.beginPath(); g.moveTo(0, h); g.lineTo(0, skyH);
      for (let i = 0; i <= 20; i++) g.lineTo(i / 20 * w, skyH - h * 0.05 * Math.sin(i * 0.5 + 1) - h * 0.03 * noise(i));
      g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = '#142238'; g.fillRect(0, h * 0.8, w, h * 0.2);
      for (let i = 0; i < 26; i++) {
        const x = w * (0.25 + 0.7 * hash(i * 3.3)), y = h * (0.8 + 0.12 * hash(i * 1.1)), s = m * (0.03 + 0.02 * hash(i));
        g.fillStyle = '#2a3a5a'; g.fillRect(x, y - s * 0.6, s, s * 0.6);
        g.fillStyle = '#3a4a6a'; g.beginPath(); g.moveTo(x - s * 0.1, y - s * 0.6); g.lineTo(x + s / 2, y - s); g.lineTo(x + s * 1.1, y - s * 0.6); g.fill();
        if (hash(i * 7) > 0.4) { g.fillStyle = '#f2d24d'; g.fillRect(x + s * 0.3, y - s * 0.4, s * 0.2, s * 0.2); }
      }
      const cx = w * 0.58; g.fillStyle = '#2a3a5a'; // church spire
      g.beginPath(); g.moveTo(cx, h * 0.62); g.lineTo(cx + m * 0.02, h * 0.8); g.lineTo(cx - m * 0.02, h * 0.8); g.fill();
    }), 0, 0);
    // cypress: dark flame-like tree that sways
    ctx.fillStyle = '#10210f';
    const cx = w * 0.12, base = h, top = h * 0.08;
    ctx.beginPath(); ctx.moveTo(cx - m * 0.09, base);
    for (let k = 0; k <= 12; k++) { const v = k / 12; ctx.lineTo(cx - m * 0.09 * (1 - v) + Math.sin(t * 1.2 + v * 6) * m * 0.012 * v - m * 0.02 * Math.sin(v * 9), base - (base - top) * v); }
    for (let k = 12; k >= 0; k--) { const v = k / 12; ctx.lineTo(cx + m * 0.08 * (1 - v) + Math.sin(t * 1.2 + v * 6) * m * 0.012 * v + m * 0.02 * Math.sin(v * 11), base - (base - top) * v); }
    ctx.fill();
    ctx.strokeStyle = '#2a4a22'; ctx.lineWidth = Math.max(1.5, m * 0.006);
    for (let k = 0; k < 30; k++) { const v = hash(k * 3.1); const x = cx + (hash(k) - 0.5) * m * 0.1 * (1 - v); const y = base - (base - top) * v; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(t + k) * m * 0.01, y - m * 0.05); ctx.stroke(); }
    frame(ctx, w, h, p);
  }, true, { params: [FRAME_PARAM] });

  // ------------------------------------------------------------- Hokusai: rolling ukiyo-e waves
  def('art-hokusai', 'Great waves (after Hokusai)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.drawImage(cached('hokusai-sky', w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
      sky.addColorStop(0, '#d9c9a3'); sky.addColorStop(1, '#efe3c4');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      // paper grain
      for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(120,90,50,${0.05 * hash(i)})`; g.fillRect(hash(i * 3) * w, hash(i * 5) * h, 3, 3); }
      // mount Fuji
      const fx = w * 0.62, fy = h * 0.62, fw = m * 0.35;
      g.fillStyle = '#2b4a6e'; g.beginPath(); g.moveTo(fx - fw, fy); g.lineTo(fx - fw * 0.12, fy - fw * 0.42); g.lineTo(fx + fw * 0.12, fy - fw * 0.42); g.lineTo(fx + fw, fy); g.fill();
      g.fillStyle = '#f5f0e0'; g.beginPath(); g.moveTo(fx - fw * 0.12, fy - fw * 0.42); g.lineTo(fx + fw * 0.12, fy - fw * 0.42); g.lineTo(fx + fw * 0.3, fy - fw * 0.22);
      for (let k = 0; k < 5; k++) g.lineTo(fx + fw * 0.3 - k * fw * 0.15, fy - fw * (k % 2 ? 0.25 : 0.2));
      g.lineTo(fx - fw * 0.3, fy - fw * 0.22); g.closePath(); g.fill();
    }), 0, 0);
    // wave layers back→front; each is a row of curling crests
    const layers = [[0.66, 0.09, 0.02, '#4a6f96'], [0.76, 0.14, 0.04, '#2d5280'], [0.88, 0.22, 0.07, '#1d3a63']];
    layers.forEach(([base, amp, speed, col], li) => {
      const crestW = m * (0.5 + li * 0.25);
      const off = (t * speed * m * 4) % crestW;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(0, h);
      const pts = [];
      for (let x = -crestW + off; x <= w + crestW; x += crestW) {
        const sw = 0.85 + 0.3 * Math.sin(t * 0.7 + x * 0.01 + li);
        const top = h * base - h * amp * sw;
        // rise slowly, then curl over sharply
        ctx.lineTo(x, h * base);
        ctx.bezierCurveTo(x + crestW * 0.45, h * base, x + crestW * 0.55, top, x + crestW * 0.78, top);
        ctx.quadraticCurveTo(x + crestW * 0.95, top + h * amp * 0.1, x + crestW * 0.86, top + h * amp * 0.45);
        ctx.quadraticCurveTo(x + crestW * 0.9, h * base - h * amp * 0.2, x + crestW, h * base);
        pts.push([x + crestW * 0.78, top, crestW, amp]);
      }
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      // inner lines that follow the swell
      ctx.strokeStyle = 'rgba(220,235,245,0.35)'; ctx.lineWidth = Math.max(1, m * 0.003);
      for (const [cx, top, cw] of pts) for (let k = 1; k <= 3; k++) {
        ctx.beginPath(); ctx.moveTo(cx - cw * 0.6, h * base + k * m * 0.015);
        ctx.quadraticCurveTo(cx - cw * 0.15, top + k * m * 0.03, cx + cw * 0.05, top + k * m * 0.025); ctx.stroke();
      }
      // foam claws along each crest
      ctx.fillStyle = '#f6f2e6';
      for (const [cx, top, cw, a] of pts) {
        for (let k = 0; k < 7; k++) {
          const u = k / 6;
          const fx = cx - cw * 0.12 + u * cw * 0.2, fy = top + Math.sin(u * Math.PI) * -m * 0.01 + u * h * a * 0.3;
          const r = m * 0.012 * (1.2 - u * 0.5);
          ctx.beginPath(); ctx.arc(fx, fy, r, 0, TAU); ctx.fill();
          const ca = 0.6 + u * 1.4 + Math.sin(t * 3 + k + li) * 0.15;
          ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(ca) * r * 2.6, fy + Math.sin(ca) * r * 2.6); ctx.lineTo(fx + Math.cos(ca + 0.6) * r, fy + Math.sin(ca + 0.6) * r); ctx.fill();
        }
      }
      // spray
      for (let k = 0; k < 12; k++) {
        const u = fract(t * 0.5 + hash(k + li * 20));
        const [cx, top] = pts[k % pts.length] || [0, 0];
        ctx.globalAlpha = 1 - u;
        ctx.beginPath(); ctx.arc(cx + u * m * 0.08, top - Math.sin(u * Math.PI) * m * 0.06, m * 0.006, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    frame(ctx, w, h, p);
  }, true, { params: [FRAME_PARAM] });

  // ------------------------------------------------------------- Klee: magic squares
  const KLEE = {
    warm: ['#c8553d', '#e8a15a', '#f2d28a', '#8e5a3c', '#b8735a', '#d9b8a0', '#6e7a5a', '#a85a6e'],
    cool: ['#4a6f8e', '#7fa3b8', '#c9d6c0', '#5a8a7a', '#8e7aa8', '#d8c9a8', '#3a4a6e', '#a8b87f'],
  };
  def('art-klee', 'Magic squares (after Klee)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const pal = KLEE[p.palette] || KLEE.warm;
    const cols = 7, rows = 5;
    const xs = [0], ys = [0];
    for (let i = 1; i < cols; i++) xs.push(xs[i - 1] + (0.7 + 0.6 * hash(i * 3.3)));
    for (let j = 1; j < rows; j++) ys.push(ys[j - 1] + (0.7 + 0.6 * hash(j * 5.7)));
    const sx = w / (xs[cols - 1] + 0.7 + 0.6 * hash(99)), sy = h / (ys[rows - 1] + 0.7 + 0.6 * hash(77));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = xs[i] * sx, y = ys[j] * sy, cw = (i + 1 < cols ? xs[i + 1] * sx : w) - x, ch = (j + 1 < rows ? ys[j + 1] * sy : h) - y;
      const id = i * 13 + j * 7;
      const speed = 0.08 + 0.08 * hash(id);
      const pos = t * speed + hash(id * 2) * 10;
      const k = Math.floor(pos), u = ease((pos - k) * 3 - 2); // hold, then blend in the last third
      const c1 = pal[(id + k) % pal.length], c2 = pal[(id + k + 3) % pal.length];
      ctx.fillStyle = c1; ctx.fillRect(x, y, cw + 1, ch + 1);
      ctx.globalAlpha = u; ctx.fillStyle = c2; ctx.fillRect(x, y, cw + 1, ch + 1); ctx.globalAlpha = 1;
      // watercolour texture
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + cw * 0.1, y + ch * 0.1, cw * 0.5 * hash(id * 3), ch * 0.6);
      // a few cells carry little symbols
      const sym = Math.floor(hash(id * 9) * 12);
      ctx.strokeStyle = 'rgba(40,25,20,0.75)'; ctx.fillStyle = 'rgba(40,25,20,0.75)'; ctx.lineWidth = Math.max(1.5, Math.min(cw, ch) * 0.05);
      const cx = x + cw / 2, cy = y + ch / 2, r = Math.min(cw, ch) * 0.22;
      ctx.beginPath();
      if (sym === 0) { ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
      else if (sym === 1) { ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.moveTo(cx + r * 0.4, cy - r * 0.5); ctx.lineTo(cx + r, cy); ctx.lineTo(cx + r * 0.4, cy + r * 0.5); ctx.stroke(); }
      else if (sym === 2) { ctx.arc(cx, cy, r, 0.6, TAU - 0.6); ctx.stroke(); }
      else if (sym === 3) { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r); ctx.lineTo(cx - r, cy + r); ctx.closePath(); ctx.stroke(); }
      else if (sym === 4) { ctx.arc(cx + Math.sin(t + id) * r * 0.3, cy, r * 0.3, 0, TAU); ctx.fill(); }
    }
    frame(ctx, w, h, p);
  }, true, {
    params: [{ key: 'palette', label: 'Palette', type: 'select', default: 'warm', options: [['warm', 'Warm earth'], ['cool', 'Cool']] }, FRAME_PARAM],
  });

  // ------------------------------------------------------------- Mondrian: rearranging grid
  function mondrianLayout(k) {
    const xs = [], ys = [];
    const nx = 2 + Math.floor(hash(k * 3.1) * 3), ny = 2 + Math.floor(hash(k * 5.3) * 3);
    for (let i = 0; i < nx; i++) xs.push((i + 0.25 + 0.5 * hash(k * 7 + i)) / nx);
    for (let j = 0; j < ny; j++) ys.push((j + 0.25 + 0.5 * hash(k * 11 + j)) / ny);
    return { xs: xs.sort(), ys: ys.sort() };
  }
  def('art-mondrian', 'Primary grid (after Mondrian)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const dur = Math.max(2, +p.seconds || 6);
    const pos = t / dur, k = Math.floor(pos), u = ease(((pos - k) - 0.75) / 0.25); // hold, then slide
    const A = mondrianLayout(k), B = mondrianLayout(k + 1);
    const lerpArr = (a, b) => { const n = Math.max(a.length, b.length); const r = []; for (let i = 0; i < n; i++) { const av = a[Math.min(i, a.length - 1)], bv = b[Math.min(i, b.length - 1)]; r.push(av + (bv - av) * u); } return r; };
    const xs = [0, ...lerpArr(A.xs, B.xs), 1].map((v) => v * w), ys = [0, ...lerpArr(A.ys, B.ys), 1].map((v) => v * h);
    ctx.fillStyle = '#f4f1e8'; ctx.fillRect(0, 0, w, h);
    const colors = ['#d4282c', '#1f4fa3', '#f2c518', '#111'];
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
      const id = i * 17 + j * 31;
      const pickA = hash(k * 13 + id), pickB = hash((k + 1) * 13 + id);
      const col = (v) => (v > 0.82 ? colors[0] : v > 0.7 ? colors[1] : v > 0.6 ? colors[2] : v > 0.57 ? colors[3] : null);
      const ca = col(pickA), cb = col(pickB);
      if (ca) { ctx.globalAlpha = 1 - u; ctx.fillStyle = ca; ctx.fillRect(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]); }
      if (cb) { ctx.globalAlpha = u; ctx.fillStyle = cb; ctx.fillRect(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]); }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#111';
    const lw = Math.max(3, m * 0.022);
    for (const x of xs.slice(1, -1)) ctx.fillRect(x - lw / 2, 0, lw, h);
    for (const y of ys.slice(1, -1)) ctx.fillRect(0, y - lw / 2, w, lw);
    frame(ctx, w, h, p);
  }, true, {
    params: [{ key: 'seconds', label: 'Seconds between changes', type: 'number', min: 2, max: 30, step: 1, default: 6 }, FRAME_PARAM],
  });

  // ------------------------------------------------------------- Kandinsky: squares with concentric circles
  const KAND = ['#e63b2e', '#f2b81f', '#1f5fae', '#2e9e5a', '#7a3aa8', '#f28a2e', '#1a1a1a', '#e8e0c8', '#d94a8c', '#3ab0c8'];
  def('art-kandinsky', 'Concentric circles (after Kandinsky)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const cell = m / (+p.rows || 3);
    const nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(h / cell));
    const cw = w / nx, ch = h / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const id = i * 7 + j * 13;
      const x = i * cw, y = j * ch;
      ctx.fillStyle = KAND[(id * 3) % KAND.length]; ctx.fillRect(x, y, cw + 1, ch + 1);
      const cx = x + cw * (0.45 + 0.1 * hash(id)), cy = y + ch * (0.45 + 0.1 * hash(id * 2));
      const R = Math.min(cw, ch) * 0.42;
      const rings = 4 + Math.floor(hash(id * 3) * 3);
      for (let r = 0; r < rings; r++) {
        const rr = R * (1 - r / rings) * (1 + 0.04 * Math.sin(t * 1.5 + id + r));
        const ci = (id + r * 3 + Math.floor(t * 0.4 + hash(id) * 5)) % KAND.length;
        ctx.fillStyle = KAND[ci];
        ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.5 + r) * R * 0.03 * r, cy, rr, rr * (0.92 + 0.08 * hash(id + r)), hash(id + r), 0, TAU); ctx.fill();
      }
      // painterly edge
      ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
    }
    frame(ctx, w, h, p);
  }, true, {
    params: [{ key: 'rows', label: 'Rows of squares', type: 'number', min: 1, max: 5, step: 1, default: 3 }, FRAME_PARAM],
  });

  // ------------------------------------------------------------- da Vinci: living sketchbook
  def('art-davinci', 'Sketchbook (after da Vinci)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.drawImage(cached('parchment', w, h, (g) => {
      const gr = g.createRadialGradient(w / 2, h / 2, m * 0.2, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      gr.addColorStop(0, '#e9d7a8'); gr.addColorStop(1, '#b8945a');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(120,80,30,${0.06 * hash(i)})`; g.beginPath(); g.arc(hash(i * 3) * w, hash(i * 7) * h, m * 0.1 * hash(i * 5), 0, TAU); g.fill(); }
      // lines of mirror-writing notes (squiggles)
      g.strokeStyle = 'rgba(90,55,25,0.45)'; g.lineWidth = Math.max(1, m * 0.003);
      for (let r = 0; r < 14; r++) {
        const y = h * (0.06 + r * 0.065);
        if (y > h * 0.95) break;
        const x0 = w * (0.62 + 0.05 * hash(r)), x1 = w * 0.95;
        g.beginPath(); g.moveTo(x1, y);
        for (let x = x1; x > x0; x -= m * 0.008) g.lineTo(x, y + Math.sin(x * 0.9 + r) * m * 0.006 + (hash(x + r) - 0.5) * m * 0.004);
        g.stroke();
      }
    }), 0, 0);
    const ink = 'rgba(70,40,15,0.85)';
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.2, m * 0.004); ctx.lineCap = 'round';
    const cyc = fract(t / 16);
    const drawn = ease(cyc / 0.4) * (1 - ease((cyc - 0.92) / 0.08)); // ink draws in, holds, fades
    const reveal = (fn, len) => { ctx.setLineDash([len * drawn, len]); fn(); ctx.setLineDash([]); };
    // gears turning (left)
    const gear = (cx, cy, r, teeth, ang) => {
      ctx.beginPath();
      for (let i = 0; i <= teeth * 2; i++) { const a = ang + i / (teeth * 2) * TAU; const rr = i % 2 ? r : r * 1.15; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.2, 0, TAU); ctx.stroke();
      for (let s = 0; s < 4; s++) { const a = ang + s * Math.PI / 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2); ctx.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85); ctx.stroke(); }
    };
    const g1 = m * 0.12;
    reveal(() => { gear(w * 0.16, h * 0.3, g1, 12, t * 0.4); gear(w * 0.16 + g1 * 2.05, h * 0.3 + g1 * 0.3, g1 * 0.75, 9, -t * 0.4 * 12 / 9 + 0.2); }, m * 6);
    // proportion study: circle, square and a figure whose arms and legs swing between two poses
    const fx = w * 0.42, fy = h * 0.55, R = m * 0.24;
    reveal(() => {
      ctx.beginPath(); ctx.arc(fx, fy, R, 0, TAU); ctx.stroke();
      ctx.strokeRect(fx - R * 0.82, fy - R * 0.72, R * 1.64, R * 1.64);
      const s = 0.5 + 0.5 * Math.sin(t * 0.8);
      ctx.beginPath(); ctx.arc(fx, fy - R * 0.55, R * 0.12, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx, fy - R * 0.43); ctx.lineTo(fx, fy + R * 0.15); ctx.stroke();
      for (const d of [-1, 1]) {
        const armA = -0.15 * s - 0.5 * (1 - s);
        ctx.beginPath(); ctx.moveTo(fx, fy - R * 0.3); ctx.lineTo(fx + d * R * 0.82 * Math.cos(armA), fy - R * 0.3 + R * 0.82 * Math.sin(armA)); ctx.stroke();
        const legA = Math.PI / 2 - d * (0.08 + 0.4 * (1 - s)) * -1;
        ctx.beginPath(); ctx.moveTo(fx, fy + R * 0.15); ctx.lineTo(fx + d * R * 0.75 * Math.cos(legA) * (0.15 + 0.85 * (1 - s)) + d * R * 0.08, fy + R * 0.15 + R * 0.75 * Math.sin(legA)); ctx.stroke();
      }
    }, m * 8);
    // flying machine wing, flapping (right/top)
    const wx = w * 0.8, wy = h * 0.72, ws = m * 0.22, flap = Math.sin(t * 1.6) * 0.35;
    reveal(() => {
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(-0.2 + flap);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-ws * 0.6, -ws * 0.5, -ws * 1.1, -ws * 0.25);
      for (let k = 0; k < 5; k++) ctx.quadraticCurveTo(-ws * (1.0 - k * 0.22), ws * 0.02, -ws * (0.88 - k * 0.22), -ws * 0.05);
      ctx.stroke();
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-ws * (1.05 - k * 0.22), -ws * (0.22 - k * 0.03)); ctx.stroke(); }
      ctx.restore();
    }, m * 5);
    frame(ctx, w, h, p);
  }, true, { params: [FRAME_PARAM] });
})();

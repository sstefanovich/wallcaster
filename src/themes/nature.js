'use strict';
// Nature: waterfall, aquarium, fireplace fire, northern lights.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { cached, glow, noise, fract, hash, TAU, fadeSprite } = M.fx;
  const G = 'Nature';

  // ------------------------------------------------------------- Waterfall
  function waterColumn(ctx, x0, x1, top, bottom, t, m, density) {
    const w = x1 - x0, hgt = bottom - top;
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, '#0b3a5c'); g.addColorStop(0.5, '#1a6f9a'); g.addColorStop(1, '#0b3a5c');
    ctx.fillStyle = g; ctx.fillRect(x0, top, w, hgt);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, top, w, hgt); ctx.clip();
    const streak = fadeSprite('#dcf5ff');
    const n = Math.round(density * w / m);
    for (let i = 0; i < n; i++) {
      const x = x0 + hash(i * 1.7) * w;
      const len = hgt * (0.08 + 0.25 * hash(i * 3.1));
      const speed = hgt * (0.55 + 0.6 * hash(i * 5.3));
      const y = top + fract(t * speed / (hgt + len) + hash(i * 7.9)) * (hgt + len) - len;
      const lw = Math.max(1, m * (0.002 + 0.006 * hash(i * 2.2)));
      ctx.globalAlpha = 0.15 + 0.45 * hash(i * 4.4);
      ctx.drawImage(streak, x, y, lw, len);
    }
    ctx.globalAlpha = 1;
    // bright lip at the top edge
    const lip = ctx.createLinearGradient(0, top, 0, top + hgt * 0.06);
    lip.addColorStop(0, 'rgba(235,250,255,0.85)'); lip.addColorStop(1, 'rgba(235,250,255,0)');
    ctx.fillStyle = lip; ctx.fillRect(x0, top, w, hgt * 0.06);
    ctx.restore();
  }

  function foam(ctx, x0, x1, y, t, m) {
    for (let i = 0; i < 26; i++) {
      const x = x0 + (i + 0.5) / 26 * (x1 - x0) + Math.sin(t * 2 + i) * m * 0.01;
      const r = m * (0.05 + 0.04 * noise(t * 1.5 + i * 3));
      const fg = ctx.createRadialGradient(x, y, 0, x, y, r);
      fg.addColorStop(0, 'rgba(240,250,255,0.55)'); fg.addColorStop(1, 'rgba(240,250,255,0)');
      ctx.fillStyle = fg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  def('nat-waterfall', 'Waterfall', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const density = { gentle: 140, strong: 320 }[p.flow] || 220;
    if (p.style === 'full') {
      waterColumn(ctx, 0, w, 0, h, t, m, density);
      foam(ctx, 0, w, h * 0.97, t, m);
      return;
    }
    // scene: rock cliff, waterfall in the middle, pool with ripples
    const base = cached('waterfall-scene', w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.5);
      sky.addColorStop(0, '#0a1a2a'); sky.addColorStop(1, '#1c3a3a');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      const rock = (x0, x1, dir) => {
        const rg = g.createLinearGradient(x0, 0, x1, 0);
        rg.addColorStop(0, dir < 0 ? '#2c2a28' : '#4a4540'); rg.addColorStop(1, dir < 0 ? '#4a4540' : '#2c2a28');
        g.fillStyle = rg;
        g.beginPath(); g.moveTo(x0, h);
        for (let i = 0; i <= 20; i++) {
          const y = h * (0.08 + i / 20 * 0.8);
          g.lineTo((dir < 0 ? x1 : x0) + dir * (noise(i * 0.9 + (dir < 0 ? 3 : 9)) * w * 0.06), y);
        }
        g.lineTo(dir < 0 ? x0 : x1, h * 0.88); g.lineTo(dir < 0 ? x0 : x1, 0); g.lineTo(dir < 0 ? x0 : x1, h);
        g.closePath(); g.fill();
        // moss
        g.fillStyle = 'rgba(60,110,50,0.55)';
        for (let i = 0; i < 25; i++) {
          const x = x0 + hash(i * 3.3 + dir) * (x1 - x0), y = h * (0.1 + 0.75 * hash(i * 5.7 + dir));
          g.beginPath(); g.ellipse(x, y, m * 0.03, m * 0.012, hash(i) * 3, 0, TAU); g.fill();
        }
      };
      rock(0, w * 0.33, -1);
      rock(w * 0.67, w, 1);
      // greenery at the top
      g.fillStyle = '#163d1e';
      for (let i = 0; i < 40; i++) {
        const x = hash(i * 2.9) * w, y = h * 0.07 * hash(i * 6.1);
        g.beginPath(); g.arc(x, y, m * (0.03 + 0.04 * hash(i * 4.2)), 0, TAU); g.fill();
      }
    });
    ctx.drawImage(base, 0, 0);
    waterColumn(ctx, w * 0.33, w * 0.67, h * 0.06, h * 0.85, t, m, density);
    // pool
    const pg = ctx.createLinearGradient(0, h * 0.84, 0, h);
    pg.addColorStop(0, '#16506e'); pg.addColorStop(1, '#0a2638');
    ctx.fillStyle = pg; ctx.fillRect(0, h * 0.84, w, h * 0.16);
    ctx.strokeStyle = 'rgba(200,235,255,0.35)'; ctx.lineWidth = Math.max(1, m * 0.003);
    for (let k = 0; k < 5; k++) {
      const u = fract(t * 0.35 + k / 5);
      ctx.globalAlpha = 1 - u;
      ctx.beginPath(); ctx.ellipse(w / 2, h * 0.88, w * (0.18 + 0.3 * u), h * (0.02 + 0.04 * u), 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    foam(ctx, w * 0.3, w * 0.7, h * 0.86, t, m);
  }, true, {
    params: [
      { key: 'style', label: 'Style', type: 'select', default: 'scene', options: [['scene', 'Cliff & pool scene'], ['full', 'Whole surface is water']] },
      { key: 'flow', label: 'Flow', type: 'select', default: 'normal', options: [['gentle', 'Gentle'], ['normal', 'Normal'], ['strong', 'Strong']] },
    ],
  });

  // ------------------------------------------------------------- Aquarium
  function fish(ctx, x, y, s, dir, color, t, i) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    const wag = Math.sin(t * 8 + i) * 0.25;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.5, s * 0.24, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(-s * 0.45, 0); ctx.rotate(wag);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s * 0.32, -s * 0.22); ctx.lineTo(-s * 0.32, s * 0.22); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(s * 0.05, -s * 0.06, s * 0.28, s * 0.07, -0.1, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.05, s * 0.06, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(s * 0.32, -s * 0.05, s * 0.03, 0, TAU); ctx.fill();
    ctx.restore();
  }

  def('nat-aquarium', 'Aquarium', G, (ctx, w, h, t) => {
    const m = Math.min(w, h);
    const base = cached('aquarium', w, h, (g) => {
      const water = g.createLinearGradient(0, 0, 0, h);
      water.addColorStop(0, '#0d6b9a'); water.addColorStop(0.7, '#06324f'); water.addColorStop(1, '#041a2a');
      g.fillStyle = water; g.fillRect(0, 0, w, h);
      const sand = g.createLinearGradient(0, h * 0.86, 0, h);
      sand.addColorStop(0, '#c9a66b'); sand.addColorStop(1, '#7a5f34');
      g.fillStyle = sand;
      g.beginPath(); g.moveTo(0, h);
      for (let i = 0; i <= 30; i++) g.lineTo(i / 30 * w, h * (0.88 - 0.02 * Math.sin(i * 0.7)));
      g.lineTo(w, h); g.closePath(); g.fill();
      for (let i = 0; i < 14; i++) {
        g.fillStyle = ['#6b6b6b', '#8a7f72', '#4f5560'][i % 3];
        g.beginPath(); g.ellipse(hash(i * 3.1) * w, h * (0.9 + 0.06 * hash(i * 1.9)), m * (0.02 + 0.03 * hash(i)), m * 0.018, 0, 0, TAU); g.fill();
      }
    });
    ctx.drawImage(base, 0, 0);
    // light rays from the surface
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = w * (0.1 + 0.8 * hash(i * 4.4)) + Math.sin(t * 0.3 + i) * w * 0.05;
      const a = 0.05 + 0.05 * noise(t * 0.5 + i * 7);
      const rg = ctx.createLinearGradient(0, 0, 0, h * 0.85);
      rg.addColorStop(0, `rgba(180,235,255,${a})`); rg.addColorStop(1, 'rgba(180,235,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.moveTo(x - w * 0.03, 0); ctx.lineTo(x + w * 0.03, 0); ctx.lineTo(x + w * 0.12, h * 0.85); ctx.lineTo(x - w * 0.02, h * 0.85); ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // swaying seaweed
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const x = w * (0.05 + 0.9 * hash(i * 7.3));
      const len = h * (0.2 + 0.25 * hash(i * 2.6));
      ctx.strokeStyle = i % 2 ? '#1f7a3a' : '#2f9a4a';
      ctx.lineWidth = Math.max(2, m * 0.014);
      ctx.beginPath(); ctx.moveTo(x, h * 0.9);
      for (let k = 1; k <= 8; k++) {
        const u = k / 8;
        ctx.lineTo(x + Math.sin(t * 1.2 + i + u * 3) * m * 0.03 * u, h * 0.9 - len * u);
      }
      ctx.stroke();
    }
    // fish
    const cols = ['#ff7a1a', '#ffd21a', '#3ad4ff', '#ff4fa0', '#9b6bff', '#ffffff'];
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 ? 1 : -1;
      const period = 10 + hash(i * 3.7) * 10;
      const u = fract(t / period + hash(i * 1.3));
      const s = m * (0.08 + 0.08 * hash(i * 5.9));
      const x = dir > 0 ? -s + u * (w + 2 * s) : w + s - u * (w + 2 * s);
      const y = h * (0.15 + 0.6 * hash(i * 8.2)) + Math.sin(t * 0.8 + i) * h * 0.04;
      fish(ctx, x, y, s, dir, cols[i % cols.length], t, i);
    }
    // bubbles
    ctx.strokeStyle = 'rgba(220,245,255,0.7)'; ctx.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const r = m * (0.004 + 0.01 * hash(i * 2.2));
      const y = h * 0.9 - fract(t * (0.08 + 0.1 * hash(i)) + hash(i * 6.6)) * h * 0.95;
      const x = w * (0.2 + 0.15 * hash(i % 3)) + (i % 3) * w * 0.25 + Math.sin(t * 2 + i) * m * 0.01;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    }
  }, true);

  // ------------------------------------------------------------- Fireplace fire
  const FIRE = ['#fff3b0', '#ffc233', '#ff7a00', '#c42a00'];
  def('nat-fire', 'Fireplace fire', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const baseY = h * 0.82;
    const spread = Math.min(w * 0.7, h * 0.9);
    const flameH = h * ({ low: 0.45, medium: 0.6, roaring: 0.75 }[p.size] || 0.6);
    // glow behind the fire
    const bg = ctx.createRadialGradient(w / 2, baseY, 0, w / 2, baseY, spread * 0.9);
    bg.addColorStop(0, `rgba(255,120,20,${0.35 * (0.85 + 0.15 * noise(t * 5))})`); bg.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // flame tongues: each a teardrop whose height and lean flicker; drawn in 3 nested layers
    const tongue = (x, bw, fh, lean, col, a) => {
      ctx.globalAlpha = a; ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x - bw / 2, baseY);
      ctx.bezierCurveTo(x - bw * 0.6, baseY - fh * 0.45, x + lean * 0.4 - bw * 0.15, baseY - fh * 0.7, x + lean, baseY - fh);
      ctx.bezierCurveTo(x + lean * 0.4 + bw * 0.15, baseY - fh * 0.7, x + bw * 0.6, baseY - fh * 0.45, x + bw / 2, baseY);
      ctx.closePath(); ctx.fill();
    };
    const T = 9;
    const layers = [[1, FIRE[3], 0.85], [0.72, FIRE[2], 0.9], [0.45, FIRE[1], 0.95], [0.22, FIRE[0], 0.95]];
    for (const [k, col, a] of layers) {
      for (let i = 0; i < T; i++) {
        const u = (i + 0.5) / T - 0.5;                       // -0.5..0.5 across the fire
        const centre = 1 - Math.abs(u) * 1.6;                 // taller in the middle
        const fl = 0.55 + 0.45 * noise(t * 3.2 + i * 7.3) + 0.15 * Math.sin(t * 11 + i * 2);
        const fh = flameH * centre * fl * (0.55 + 0.45 * k);
        const bw = spread / T * 2.1 * (0.5 + 0.5 * k);
        const lean = (noise(t * 1.7 + i * 3.1) - 0.5) * m * 0.12;
        tongue(w / 2 + u * spread * 0.85, bw, fh, lean, col, a);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, w / 2, baseY - flameH * 0.2, m * 0.12, '#ff8a00', 0.25 * (0.8 + 0.2 * noise(t * 6)));
    // sparks
    for (let i = 0; i < 25; i++) {
      const u = fract(t * (0.25 + 0.2 * hash(i * 2.1)) + hash(i * 4.9));
      const x = w / 2 + (hash(i * 6.2) - 0.5) * spread * 0.7 + Math.sin(t * 3 + i) * m * 0.04;
      glow(ctx, x, baseY - flameH * 0.4 - u * h * 0.5, m * 0.004, '#ffb020', (1 - u) * 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
    // crossed logs with glowing ends, and coals underneath
    const coal = ctx.createRadialGradient(w / 2, baseY + m * 0.05, 0, w / 2, baseY + m * 0.05, spread * 0.5);
    coal.addColorStop(0, `rgba(255,${Math.round(90 + 50 * noise(t * 2))},0,0.9)`); coal.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = coal;
    ctx.beginPath(); ctx.ellipse(w / 2, baseY + m * 0.06, spread * 0.5, m * 0.06, 0, 0, TAU); ctx.fill();
    const logR = m * 0.045;
    for (const ang of [0.22, -0.22]) {
      ctx.save();
      ctx.translate(w / 2, baseY + m * 0.05);
      ctx.rotate(ang);
      const L = spread * 0.42;
      const lg = ctx.createLinearGradient(0, -logR, 0, logR);
      lg.addColorStop(0, '#6b3f1d'); lg.addColorStop(0.5, '#4a2a12'); lg.addColorStop(1, '#1e0f05');
      ctx.fillStyle = lg;
      ctx.fillRect(-L, -logR, L * 2, logR * 2);
      ctx.strokeStyle = 'rgba(20,8,2,0.6)'; ctx.lineWidth = Math.max(1, m * 0.004);
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-L, k * logR * 0.35); ctx.lineTo(L, k * logR * 0.35 + logR * 0.1); ctx.stroke(); }
      for (const e of [-L, L]) { // cut ends with growth rings
        ctx.fillStyle = '#c08a55'; ctx.beginPath(); ctx.ellipse(e, 0, logR * 0.45, logR, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8a5a30'; ctx.beginPath(); ctx.ellipse(e, 0, logR * 0.25, logR * 0.55, 0, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = `rgba(255,${Math.round(100 + 80 * noise(t * 4 + ang * 9))},0,0.55)`; // embers along the top
      ctx.fillRect(-L * 0.6, -logR, L * 1.2, logR * 0.25);
      ctx.restore();
    }
  }, true, {
    params: [{ key: 'size', label: 'Fire', type: 'select', default: 'medium', options: [['low', 'Low'], ['medium', 'Medium'], ['roaring', 'Roaring']] }],
  });

  // ------------------------------------------------------------- Northern lights
  def('nat-aurora', 'Northern lights', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const base = cached(`aurora|${p.landscape}`, w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#00030a'); sky.addColorStop(1, '#03142a');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      for (let i = 0; i < 120; i++) {
        g.globalAlpha = 0.25 + 0.6 * hash(i * 2.7);
        g.beginPath(); g.arc(hash(i * 1.3) * w, hash(i * 4.1) * h * 0.8, Math.max(0.6, m * 0.0025), 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    });
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    const ribbons = [['#2bff88', 0.35, 0], ['#28d9c0', 0.45, 5], ['#b05bff', 0.25, 11]];
    const step = Math.max(3, Math.round(w / 200));
    for (const [col, yb, seed] of ribbons) {
      const spr = fadeSprite(col, 0.85);
      for (let x = 0; x < w; x += step) {
        const u = x / w;
        const y = h * (yb + 0.12 * (noise(u * 3 + t * 0.15 + seed) - 0.5) + 0.05 * Math.sin(u * 6 + t * 0.4 + seed));
        const inten = Math.pow(noise(u * 8 - t * 0.6 + seed * 2), 2);
        const len = h * (0.15 + 0.3 * noise(u * 5 + t * 0.2 + seed));
        ctx.globalAlpha = (40 + 160 * inten) / 255;
        ctx.drawImage(spr, x, y - len, step + 1, len + h * 0.02);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (p.landscape === 'on') {
      ctx.drawImage(cached('aurora-land', w, h, (g) => {
        g.fillStyle = '#000';
        g.beginPath(); g.moveTo(0, h);
        for (let i = 0; i <= 40; i++) g.lineTo(i / 40 * w, h * (0.82 - 0.08 * noise(i * 0.4) - 0.04 * Math.sin(i * 0.3)));
        g.lineTo(w, h); g.closePath(); g.fill();
        for (let i = 0; i < 18; i++) {
          const x = hash(i * 5.1) * w, b = h * (0.85 + 0.05 * hash(i)), th = m * (0.08 + 0.1 * hash(i * 2.8));
          g.beginPath(); g.moveTo(x, b - th); g.lineTo(x + th * 0.25, b); g.lineTo(x - th * 0.25, b); g.closePath(); g.fill();
        }
      }), 0, 0);
    }
  }, true, {
    params: [{ key: 'landscape', label: 'Pine horizon', type: 'select', default: 'on', options: [['on', 'On'], ['off', 'Off (ceiling)']] }],
  });
})();

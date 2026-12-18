'use strict';
// Make your own: scenes driven entirely by your text, colours and settings.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { glow, noise, fract, clamp01, ease, hash, heart, star, TAU, fontParam, font, cached } = M.fx;
  const G = 'Make your own';

  const color = (key, label, def) => ({ key, label, type: 'color', default: def });
  const lines = (text) => String(text || '').split('|');
  const rgba = (hex, a) => { const n = parseInt(String(hex).slice(1), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  // Biggest font size at which every line fits the box.
  function fitSize(ctx, ls, fontKey, maxW, maxH, weight = '') {
    let size = maxH / ls.length / 1.15;
    ctx.font = font(fontKey, size, weight);
    const widest = Math.max(1, ...ls.map((l) => ctx.measureText(l).width));
    if (widest > maxW) size *= maxW / widest;
    return size;
  }

  // ------------------------------------------------------------- Scrolling message
  // LED dot-matrix board: text rendered small, sampled into a grid of lamps.
  const ledCache = new Map();
  function ledBitmap(text, fontKey) {
    const key = text + '|' + fontKey;
    let b = ledCache.get(key);
    if (b) return b;
    const rows = 16;
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    g.font = font(fontKey, 14, 'bold');
    c.width = Math.max(1, Math.ceil(g.measureText(text).width) + 2); c.height = rows;
    g.font = font(fontKey, 14, 'bold'); g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(text, 1, rows / 2 + 1);
    const d = g.getImageData(0, 0, c.width, rows).data;
    const on = new Uint8Array(c.width * rows);
    for (let i = 0; i < on.length; i++) on[i] = d[i * 4 + 3] > 100 ? 1 : 0;
    b = { on, cols: c.width, rows };
    ledCache.set(key, b);
    if (ledCache.size > 30) ledCache.delete(ledCache.keys().next().value);
    return b;
  }
  def('cus-marquee', 'Scrolling message', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const text = String(p.text || ' ').replace(/\|/g, '   ') + '     ';
    const speed = +p.speed || 5;
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, w, h);
    if (p.style === 'led') {
      const b = ledBitmap(text, p.font);
      const cell = h / b.rows;
      const visible = Math.ceil(w / cell) + 1;
      const offset = t * speed * 3;
      const dir = p.direction === 'right' ? -1 : 1;
      const on = new Path2D(), off = new Path2D();
      for (let c = 0; c < visible; c++) {
        const src = Math.floor(((c + offset * dir) % b.cols + b.cols) % b.cols);
        for (let r = 0; r < b.rows; r++) {
          const x = c * cell + cell / 2, y = r * cell + cell / 2;
          const path = b.on[r * b.cols + src] ? on : off;
          path.moveTo(x + cell * 0.38, y); path.arc(x, y, cell * 0.38, 0, TAU);
        }
      }
      ctx.fillStyle = rgba(p.color, 0.1); ctx.fill(off);
      ctx.save(); ctx.shadowColor = p.color; ctx.shadowBlur = cell * 0.8; ctx.fillStyle = p.color; ctx.fill(on); ctx.restore();
      return;
    }
    const size = h * 0.62;
    ctx.font = font(p.font, size, 'bold');
    ctx.textBaseline = 'middle';
    const tw = Math.max(1, ctx.measureText(text).width);
    const dir = p.direction === 'right' ? -1 : 1;
    let x = -((t * speed * h * 0.25 * dir) % tw);
    if (x > 0) x -= tw;
    if (p.style === 'neon') { ctx.shadowColor = p.color; ctx.shadowBlur = h * 0.15; }
    ctx.fillStyle = p.color;
    if (p.style === 'ticker') { // banner stripes above and below
      ctx.fillStyle = p.color; ctx.fillRect(0, 0, w, h * 0.08); ctx.fillRect(0, h * 0.92, w, h * 0.08);
    }
    ctx.fillStyle = p.color;
    for (let xx = x; xx < w; xx += tw) ctx.fillText(text, xx, h * 0.52);
    ctx.shadowBlur = 0;
  }, true, {
    params: [
      { key: 'text', label: 'Message', type: 'text', default: 'Welcome! Happy holidays from our house' },
      { key: 'style', label: 'Style', type: 'select', default: 'led', options: [['led', 'LED sign board'], ['neon', 'Neon glow'], ['plain', 'Plain'], ['ticker', 'News ticker']] },
      color('color', 'Text color', '#ffb020'), color('bg', 'Background', '#000000'),
      { key: 'speed', label: 'Speed', type: 'number', min: 1, max: 20, step: 1, default: 5 },
      { key: 'direction', label: 'Direction', type: 'select', default: 'left', options: [['left', 'Right to left'], ['right', 'Left to right']] },
      fontParam('sans'),
    ],
  });

  // ------------------------------------------------------------- Neon sign
  def('cus-neon', 'Neon sign', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const ls = lines(p.text);
    const m = Math.min(w, h);
    if (p.backing === 'brick') {
      ctx.drawImage(cached('neon-brick', w, h, (g) => {
        g.fillStyle = '#1a1210'; g.fillRect(0, 0, w, h);
        const bh = Math.max(8, h / 12), bw = bh * 2.3;
        for (let r = 0; r * bh < h; r++) for (let k = -1; k * bw < w; k++) { g.fillStyle = ['#2a1a16', '#32201a', '#26170f'][(r + k + 9) % 3]; g.fillRect(k * bw + (r % 2 ? bw / 2 : 0) + 2, r * bh + 2, bw - 4, bh - 4); }
      }), 0, 0);
    } else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }
    const size = fitSize(ctx, ls, p.font, w * 0.86, h * 0.8);
    ctx.font = font(p.font, size);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // flicker: occasional dropouts of the whole sign or of single letters
    const fl = p.flicker === 'none' ? 1 : p.flicker === 'subtle' ? 0.9 + 0.1 * noise(t * 20) : (noise(t * 3) > 0.25 ? 1 : 0.15);
    const lh = size * 1.15, y0 = h / 2 - (ls.length - 1) * lh / 2;
    ls.forEach((line, li) => {
      const col = li % 2 && p.color2 ? p.color2 : p.color;
      const chars = [...line];
      const total = ctx.measureText(line).width;
      let x = w / 2 - total / 2;
      chars.forEach((ch, ci) => {
        const cw = ctx.measureText(ch).width;
        let on = fl;
        if (p.animation === 'chase') on *= ((Math.floor(t * 6) - ci - li * 3) % (chars.length + 4) + chars.length + 4) % (chars.length + 4) < chars.length ? 1 : 0.15;
        if (p.animation === 'blink') on *= Math.floor(t * 1.5) % 2 ? 1 : 0.15;
        if (p.flicker === 'broken' && hash(ci * 7 + li) > 0.85) on *= noise(t * 12 + ci) > 0.5 ? 1 : 0.1;
        const cx = x + cw / 2, cy = y0 + li * lh;
        ctx.save();
        ctx.globalAlpha = 0.25 + 0.75 * on;
        ctx.shadowColor = col; ctx.shadowBlur = size * 0.35 * on;
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, size * 0.06); ctx.lineJoin = 'round';
        ctx.strokeText(ch, cx, cy);
        ctx.shadowBlur = size * 0.12 * on;
        ctx.strokeStyle = on > 0.5 ? '#ffffff' : col; ctx.lineWidth = Math.max(1, size * 0.02);
        ctx.strokeText(ch, cx, cy);
        ctx.restore();
        x += cw;
      });
    });
    if (p.backing === 'brick') { ctx.globalCompositeOperation = 'lighter'; glow(ctx, w / 2, h / 2, m * 0.3, '#ffffff', 0.04 * fl); ctx.globalCompositeOperation = 'source-over'; }
  }, true, {
    params: [
      { key: 'text', label: 'Text (| = new line)', type: 'text', default: 'Open|Late' },
      color('color', 'Tube color', '#ff3bd4'), color('color2', 'Second line color', '#3bf0ff'),
      fontParam('script'),
      { key: 'animation', label: 'Animation', type: 'select', default: 'steady', options: [['steady', 'Steady'], ['chase', 'Letters light in turn'], ['blink', 'Blink']] },
      { key: 'flicker', label: 'Flicker', type: 'select', default: 'subtle', options: [['none', 'None'], ['subtle', 'Subtle buzz'], ['broken', 'Faulty tubes']] },
      { key: 'backing', label: 'Behind the sign', type: 'select', default: 'brick', options: [['brick', 'Dark brick wall'], ['black', 'Black']] },
    ],
  });

  // ------------------------------------------------------------- Countdown / clock
  function parseTarget(s) {
    const m = String(s || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime();
  }
  def('cus-countdown', 'Countdown / clock', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const now = Date.now();
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, w, h);
    let big, small = p.label || '';
    if (p.mode === 'clock') {
      const d = new Date(now);
      const hr = p.hours === '12' ? ((d.getHours() + 11) % 12) + 1 : d.getHours();
      big = `${hr}:${String(d.getMinutes()).padStart(2, '0')}`;
      if (p.seconds !== 'off') big += `:${String(d.getSeconds()).padStart(2, '0')}`;
      if (!small) small = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    } else {
      const target = parseTarget(p.target);
      if (target == null) { big = 'Set a date'; small = 'Use the format 2027-01-01 00:00'; }
      else {
        let s = Math.floor((target - now) / 1000);
        if (s <= 0) {
          // done: show the message and celebrate
          big = p.done || 'Happy New Year!'; small = '';
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 60; i++) { const a = hash(i) * TAU, r = fract(t * 0.5 + hash(i * 3)) * Math.min(w, h) * 0.6; glow(ctx, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, Math.min(w, h) * 0.01, ['#ffd23b', '#ff3b6b', '#3bc8ff'][i % 3], 1 - r / (Math.min(w, h) * 0.6)); }
          ctx.globalCompositeOperation = 'source-over';
        } else {
          const d = Math.floor(s / 86400); s %= 86400;
          const hh = Math.floor(s / 3600); s %= 3600;
          const mm = Math.floor(s / 60), ss = s % 60;
          const two = (n) => String(n).padStart(2, '0');
          big = d > 0 ? `${d}d ${two(hh)}:${two(mm)}:${two(ss)}` : `${two(hh)}:${two(mm)}:${two(ss)}`;
          if (d === 0 && hh === 0 && mm === 0) big = String(ss); // last minute: huge seconds
        }
      }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const bigSize = fitSize(ctx, [big], p.font, w * 0.9, h * (small ? 0.55 : 0.7), 'bold');
    const pulse = big.length <= 2 ? 1 + 0.08 * (1 - fract(now / 1000)) : 1;
    ctx.font = font(p.font, bigSize * pulse, 'bold');
    ctx.shadowColor = p.color; ctx.shadowBlur = bigSize * 0.15;
    ctx.fillStyle = p.color; ctx.fillText(big, w / 2, small ? h * 0.42 : h / 2);
    ctx.shadowBlur = 0;
    if (small) {
      ctx.font = font(p.font, fitSize(ctx, [small], p.font, w * 0.85, h * 0.14));
      ctx.fillStyle = p.color2; ctx.fillText(small, w / 2, h * 0.78);
    }
  }, true, {
    params: [
      { key: 'mode', label: 'Show', type: 'select', default: 'countdown', options: [['countdown', 'Countdown to a date'], ['clock', 'Clock']] },
      { key: 'target', label: 'Count down to (YYYY-MM-DD HH:MM)', type: 'text', default: '2027-01-01 00:00' },
      { key: 'label', label: 'Caption', type: 'text', default: 'until the New Year' },
      { key: 'done', label: 'Message when it hits zero', type: 'text', default: 'Happy New Year!' },
      { key: 'hours', label: 'Clock hours', type: 'select', default: '12', options: [['12', '12-hour'], ['24', '24-hour']] },
      { key: 'seconds', label: 'Clock seconds', type: 'select', default: 'on', options: [['on', 'Show'], ['off', 'Hide']] },
      color('color', 'Number color', '#ffffff'), color('color2', 'Caption color', '#ffd23b'), color('bg', 'Background', '#000000'),
      fontParam('sans'),
    ],
  });

  // ------------------------------------------------------------- Color wash
  def('cus-wash', 'Color wash', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const cs = [p.c1, p.c2, p.c3];
    const sp = (+p.speed || 3) * 0.1;
    const mo = p.motion;
    if (mo === 'pulse') {
      const k = t * sp * 2, i = Math.floor(k) % 3, u = ease(fract(k));
      ctx.fillStyle = cs[i]; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = u; ctx.fillStyle = cs[(i + 1) % 3]; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
      return;
    }
    if (mo === 'blobs') {
      ctx.fillStyle = cs[2]; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) {
        const x = w * (0.5 + 0.45 * Math.sin(t * sp * (0.7 + i * 0.13) + i * 2)), y = h * (0.5 + 0.45 * Math.cos(t * sp * (0.6 + i * 0.17) + i));
        const r = Math.max(w, h) * 0.45;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(cs[i % 2], 0.9)); g.addColorStop(1, rgba(cs[i % 2], 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      return;
    }
    const a = mo === 'rotate' ? t * sp : Math.PI / 4;
    const L = Math.hypot(w, h) / 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    let g;
    if (mo === 'flow') {
      // two repeats of c1→c2→c3→c1, each 2L long, slid along so the bands move without a seam
      const off = fract(t * sp * 0.25) * 2 * L;
      const s0 = -L - off, s1 = s0 + 4 * L;
      g = ctx.createLinearGradient(w / 2 + dx * s0, h / 2 + dy * s0, w / 2 + dx * s1, h / 2 + dy * s1);
      for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, cs[k % 3]);
    } else {
      g = ctx.createLinearGradient(w / 2 - dx * L, h / 2 - dy * L, w / 2 + dx * L, h / 2 + dy * L);
      g.addColorStop(0, cs[0]); g.addColorStop(0.5, cs[1]); g.addColorStop(1, cs[2]);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, true, {
    params: [
      color('c1', 'Color 1', '#ff3b6b'), color('c2', 'Color 2', '#3b6bff'), color('c3', 'Color 3', '#ffd23b'),
      { key: 'motion', label: 'Motion', type: 'select', default: 'blobs', options: [['blobs', 'Lava-lamp blobs'], ['flow', 'Flowing bands'], ['rotate', 'Rotating gradient'], ['pulse', 'Fade between colors'], ['still', 'Still gradient']] },
      { key: 'speed', label: 'Speed', type: 'number', min: 1, max: 20, step: 1, default: 3 },
    ],
  });

  // ------------------------------------------------------------- Confetti & particles
  def('cus-particles', 'Confetti & particles', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    if (p.bg === 'clear') { /* see-through */ } else { ctx.fillStyle = p.bgcolor; ctx.fillRect(0, 0, w, h); }
    const cs = [p.c1, p.c2, p.c3];
    const n = { few: 40, some: 90, lots: 200 }[p.amount] || 90;
    const size = m * 0.035 * (+p.size || 1);
    const sp = (+p.speed || 3) * 0.03;
    for (let i = 0; i < n; i++) {
      const z = 0.4 + 0.6 * hash(i * 2.3);
      let x, y, a = 1;
      if (p.direction === 'burst') {
        const life = 2.5, u = fract(t / life + hash(i * 0.5) * 0.15);
        const ang = hash(i * 5.1) * TAU, v = (0.3 + 0.7 * hash(i * 7.3)) * m * 0.8;
        x = w / 2 + Math.cos(ang) * v * u; y = h / 2 + Math.sin(ang) * v * u + u * u * m * 0.4; a = 1 - u;
      } else if (p.direction === 'float') {
        x = fract(hash(i * 3.1) + Math.sin(t * sp + i) * 0.05) * w; y = fract(hash(i * 6.7) + Math.cos(t * sp * 0.8 + i) * 0.05) * h;
        a = 0.5 + 0.5 * Math.sin(t + i);
      } else {
        const up = p.direction === 'rise';
        const v = fract(hash(i * 4.4) + t * sp * z);
        y = up ? h + size - v * (h + 2 * size) : v * (h + 2 * size) - size;
        x = hash(i * 8.8) * w + Math.sin(t * 1.5 * z + i) * m * 0.04;
      }
      ctx.save();
      ctx.globalAlpha = a * (0.5 + 0.5 * z);
      ctx.translate(x, y); ctx.rotate(t * (hash(i) - 0.5) * 4 + i);
      const s = size * z;
      ctx.fillStyle = cs[i % 3];
      switch (p.shape) {
        case 'circles': ctx.beginPath(); ctx.arc(0, 0, s * 0.4, 0, TAU); ctx.fill(); break;
        case 'stars': star(ctx, 0, 0, s * 0.5, s * 0.22, 5); ctx.fill(); break;
        case 'hearts': heart(ctx, 0, 0, s); ctx.fill(); break;
        case 'snow': ctx.strokeStyle = cs[i % 3]; ctx.lineWidth = Math.max(1, s * 0.07); for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-s * 0.4, 0); ctx.lineTo(s * 0.4, 0); ctx.stroke(); } break;
        case 'bubbles': ctx.strokeStyle = cs[i % 3]; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath(); ctx.arc(0, 0, s * 0.45, 0, TAU); ctx.stroke(); break;
        default: ctx.scale(1, Math.cos(t * 3 + i)); ctx.fillRect(-s * 0.3, -s * 0.15, s * 0.6, s * 0.3); // paper confetti tumbling
      }
      ctx.restore();
    }
  }, true, {
    params: [
      { key: 'shape', label: 'Shape', type: 'select', default: 'confetti', options: [['confetti', 'Paper confetti'], ['circles', 'Dots'], ['stars', 'Stars'], ['hearts', 'Hearts'], ['snow', 'Snowflakes'], ['bubbles', 'Bubbles']] },
      color('c1', 'Color 1', '#ff3b6b'), color('c2', 'Color 2', '#ffd23b'), color('c3', 'Color 3', '#3bc8ff'),
      { key: 'direction', label: 'Movement', type: 'select', default: 'fall', options: [['fall', 'Fall'], ['rise', 'Rise'], ['burst', 'Burst from the center'], ['float', 'Float around']] },
      { key: 'amount', label: 'Amount', type: 'select', default: 'some', options: [['few', 'A few'], ['some', 'Some'], ['lots', 'Lots']] },
      { key: 'size', label: 'Size', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1 },
      { key: 'speed', label: 'Speed', type: 'number', min: 1, max: 20, step: 1, default: 3 },
      { key: 'bg', label: 'Background', type: 'select', default: 'color', options: [['color', 'Solid color'], ['clear', 'See-through (over another scene)']] },
      color('bgcolor', 'Background color', '#000000'),
    ],
  });

  // ------------------------------------------------------------- Patterns
  def('cus-pattern', 'Scrolling pattern', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const s = m * 0.12 * (+p.size || 1);
    const off = t * (+p.speed || 3) * s * 0.15;
    ctx.fillStyle = p.c2; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = p.c1;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate((+p.angle || 0) * Math.PI / 180);
    const R = Math.hypot(w, h) / 2 + s * 2;
    switch (p.pattern) {
      case 'checks': {
        const o = off % (s * 2);
        for (let y = -R; y < R; y += s) for (let x = -R - s * 2; x < R; x += s) if (((Math.floor((x + R * 4) / s) + Math.floor((y + R * 4) / s)) & 1) === 0) ctx.fillRect(x + o, y, s, s);
        break;
      }
      case 'dots': {
        const o = off % s;
        for (let y = -R; y < R; y += s) for (let x = -R; x < R; x += s) { ctx.beginPath(); ctx.arc(x + o + (Math.round(y / s) % 2 ? s / 2 : 0), y, s * 0.3, 0, TAU); ctx.fill(); }
        break;
      }
      case 'chevrons': {
        const o = off % (s * 2);
        ctx.lineWidth = s * 0.5; ctx.strokeStyle = p.c1; ctx.lineJoin = 'miter';
        for (let x = -R - s * 2; x < R; x += s * 2) { ctx.beginPath(); for (let y = -R; y <= R; y += s) ctx.lineTo(x + o + (Math.round(y / s) % 2 ? s * 0.6 : 0), y); ctx.stroke(); }
        break;
      }
      case 'rings': {
        ctx.restore(); ctx.save();
        const o = off % (s * 2);
        for (let r = (R * 1.5) - ((R * 1.5) % (s * 2)) + o; r > 0; r -= s * 2) { ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, TAU); ctx.arc(w / 2, h / 2, Math.max(0, r - s), 0, TAU, true); ctx.fill(); }
        break;
      }
      default: { // stripes
        const o = off % (s * 2);
        for (let x = -R - s * 2; x < R; x += s * 2) ctx.fillRect(x + o, -R, s, R * 2);
      }
    }
    ctx.restore();
  }, true, {
    params: [
      { key: 'pattern', label: 'Pattern', type: 'select', default: 'stripes', options: [['stripes', 'Stripes'], ['chevrons', 'Chevrons'], ['checks', 'Checkerboard'], ['dots', 'Polka dots'], ['rings', 'Rings']] },
      color('c1', 'Color 1', '#d8262c'), color('c2', 'Color 2', '#ffffff'),
      { key: 'angle', label: 'Angle (degrees)', type: 'number', min: 0, max: 180, step: 5, default: 45 },
      { key: 'size', label: 'Size', type: 'number', min: 0.2, max: 4, step: 0.1, default: 1 },
      { key: 'speed', label: 'Scroll speed', type: 'number', min: 0, max: 20, step: 1, default: 3 },
    ],
  });

  // ------------------------------------------------------------- Animated title
  def('cus-title', 'Animated title', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const ls = lines(p.text);
    if (p.bg !== 'clear') { ctx.fillStyle = p.bgcolor; ctx.fillRect(0, 0, w, h); }
    const size = fitSize(ctx, ls, p.font, w * 0.88, h * 0.78, 'bold');
    ctx.font = font(p.font, size, 'bold');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cycle = Math.max(3, +p.seconds || 8);
    const u = fract(t / cycle) * cycle; // seconds into this loop
    const lh = size * 1.15, y0 = h / 2 - (ls.length - 1) * lh / 2;
    const total = ls.reduce((n, l) => n + l.length, 0);
    let count = 0;
    ctx.shadowColor = p.glow; ctx.shadowBlur = p.glow === '#000000' ? 0 : size * 0.2;
    ls.forEach((line, li) => {
      const chars = [...line];
      const lw = ctx.measureText(line).width;
      let x = w / 2 - lw / 2;
      chars.forEach((ch, ci) => {
        const cw = ctx.measureText(ch).width;
        const k = count++;
        const appear = (k / Math.max(1, total)) * cycle * 0.35; // letters arrive one after another
        const out = cycle * 0.88;
        let a = 1, dy = 0, sc = 1;
        const local = u - appear;
        switch (p.animation) {
          case 'typewriter': a = local >= 0 ? 1 : 0; break;
          case 'fade': a = clamp01(local / 0.4); break;
          case 'bounce': a = local >= 0 ? 1 : 0; dy = local >= 0 ? -Math.abs(Math.sin(local * 6)) * Math.exp(-local * 3) * size * 0.6 : 0; break;
          case 'zoom': sc = local >= 0 ? 1 + 2 * Math.exp(-local * 6) : 0; a = clamp01(local * 4); break;
          case 'wave': a = 1; dy = Math.sin(t * 3 - k * 0.4) * size * 0.12; break;
          default: a = 1;
        }
        if (p.animation !== 'wave' && p.animation !== 'none') a *= 1 - clamp01((u - out) / (cycle - out)); // fade out before the loop restarts
        if (a > 0.01 && sc > 0) {
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(x + cw / 2, y0 + li * lh + dy); ctx.scale(sc, sc);
          ctx.fillStyle = p.color; ctx.fillText(ch, 0, 0);
          ctx.restore();
        }
        x += cw;
      });
    });
    ctx.shadowBlur = 0;
  }, true, {
    params: [
      { key: 'text', label: 'Text (| = new line)', type: 'text', default: 'Welcome|Friends!' },
      { key: 'animation', label: 'Animation', type: 'select', default: 'bounce', options: [['bounce', 'Bounce in'], ['typewriter', 'Typewriter'], ['fade', 'Fade in'], ['zoom', 'Zoom in'], ['wave', 'Wave'], ['none', 'Still']] },
      { key: 'seconds', label: 'Loop length (seconds)', type: 'number', min: 3, max: 30, step: 1, default: 8 },
      color('color', 'Text color', '#ffffff'), color('glow', 'Glow color (black = none)', '#3bc8ff'),
      fontParam('bold'),
      { key: 'bg', label: 'Background', type: 'select', default: 'color', options: [['color', 'Solid color'], ['clear', 'See-through (over another scene)']] },
      color('bgcolor', 'Background color', '#000000'),
    ],
  });
})();

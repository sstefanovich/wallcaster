'use strict';
// Arcade: original, self-playing retro games and an arcade marquee. All designs are original
// (genre homages, not recreations of any particular commercial game).
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { glow, fract, clamp01, hash, TAU, sim, advance, pixelText, CRT_PARAM, crt, cached, hueHex } = M.fx;
  const G = 'Arcade';
  const DT = 1 / 120;

  // Draw a pixel sprite from strings ('.' = empty, other chars index the palette).
  function sprite(ctx, rows, pal, x, y, px, flip = false) {
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][flip ? rows[r].length - 1 - c : c];
      if (ch === '.') continue;
      ctx.fillStyle = pal[ch];
      ctx.fillRect(Math.round(x + c * px), Math.round(y + r * px), Math.ceil(px), Math.ceil(px));
    }
  }

  // ------------------------------------------------------------- Brick breaker
  const BRICK_COLS = ['#ff3b6b', '#ff8a3b', '#ffd23b', '#5bff7a', '#3bc8ff', '#a05bff'];
  def('arc-bricks', 'Brick breaker (auto-play)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const s = sim(`bricks|${info.index}`, w, h, () => ({ bricks: null, score: 0, parts: [] }));
    const cols = 12, rows = 6, top = h * 0.12, bh = h * 0.045, bw = w / cols;
    const reset = () => {
      s.bricks = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s.bricks.push({ r, c, alive: true });
      s.bx = w / 2; s.by = h * 0.7; const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.8; s.speed = m * 0.9;
      s.vx = Math.cos(a) * s.speed; s.vy = Math.sin(a) * s.speed; s.px = w / 2;
    };
    if (!s.bricks) reset();
    const pw = w * 0.14, py = h * 0.92, br = m * 0.012;
    advance(s, t, DT, (dt) => {
      s.bx += s.vx * dt; s.by += s.vy * dt;
      if (s.bx < br) { s.bx = br; s.vx = Math.abs(s.vx); }
      if (s.bx > w - br) { s.bx = w - br; s.vx = -Math.abs(s.vx); }
      if (s.by < br) { s.by = br; s.vy = Math.abs(s.vy); }
      // paddle AI: follows the ball, aiming slightly off-centre to steer
      const target = s.bx + Math.sin(t * 0.7) * pw * 0.3;
      s.px += Math.max(-w * 1.2 * dt, Math.min(w * 1.2 * dt, target - s.px));
      s.px = Math.max(pw / 2, Math.min(w - pw / 2, s.px));
      if (s.vy > 0 && s.by + br >= py && s.by < py + bh && Math.abs(s.bx - s.px) < pw / 2 + br) {
        const k = (s.bx - s.px) / (pw / 2);
        const a = -Math.PI / 2 + k * 1.0;
        s.vx = Math.cos(a) * s.speed; s.vy = Math.sin(a) * s.speed; s.by = py - br;
      }
      if (s.by > h + br * 4) { s.by = h * 0.7; s.bx = s.px; s.vy = -Math.abs(s.vy); } // missed: serve again
      const c = Math.floor(s.bx / bw), r = Math.floor((s.by - top) / bh);
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        const b = s.bricks[r * cols + c];
        if (b.alive) {
          b.alive = false; s.score += (rows - r) * 10;
          const cx = (c + 0.5) * bw, cy = top + (r + 0.5) * bh;
          if (Math.abs(s.bx - cx) / bw > Math.abs(s.by - cy) / bh) s.vx = -s.vx; else s.vy = -s.vy;
          for (let k = 0; k < 10; k++) s.parts.push({ x: cx, y: cy, vx: (Math.random() - 0.5) * m, vy: (Math.random() - 0.7) * m, life: 1, col: BRICK_COLS[r] });
          if (!s.bricks.some((q) => q.alive)) reset();
        }
      }
      for (const q of s.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += m * 2 * dt; q.life -= dt * 1.5; }
      s.parts = s.parts.filter((q) => q.life > 0);
    });
    ctx.fillStyle = '#05050c'; ctx.fillRect(0, 0, w, h);
    for (const b of s.bricks) {
      if (!b.alive) continue;
      const x = b.c * bw, y = top + b.r * bh;
      ctx.fillStyle = BRICK_COLS[b.r]; ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 2, y + 2, bw - 4, (bh - 4) * 0.3);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const q of s.parts) glow(ctx, q.x, q.y, m * 0.006, q.col, q.life);
    glow(ctx, s.bx, s.by, br * 1.2, '#ffffff', 1);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#e8f0ff'; ctx.fillRect(s.px - pw / 2, py, pw, bh * 0.6);
    pixelText(ctx, `SCORE ${String(s.score).padStart(5, '0')}`, w / 2, h * 0.05, Math.max(1, m / 180), '#ffffff');
    crt(ctx, w, h, p);
  }, true, { params: [CRT_PARAM] });

  // ------------------------------------------------------------- Snake
  def('arc-snake', 'Snake (auto-play)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const cell = m / (+p.size || 18);
    const gw = Math.max(6, Math.floor(w / cell)), gh = Math.max(6, Math.floor(h / cell));
    const ox = (w - gw * cell) / 2, oy = (h - gh * cell) / 2;
    const s = sim(`snake|${info.index}|${gw}x${gh}`, w, h, () => ({ body: null }));
    const key = (x, y) => y * gw + x;
    const placeFood = () => { const occ = new Set(s.body.map(([x, y]) => key(x, y))); let f; do f = [Math.floor(Math.random() * gw), Math.floor(Math.random() * gh)]; while (occ.has(key(...f))); s.food = f; };
    const reset = () => { const y = Math.floor(gh / 2); s.body = [[4, y], [3, y], [2, y]]; s.dir = [1, 0]; s.dead = 0; s.score = 0; placeFood(); };
    if (!s.body) reset();
    // BFS from the head to the food (avoiding the body); fall back to any safe move
    const think = () => {
      const [hx, hy] = s.body[0];
      const blocked = new Set(s.body.slice(0, -1).map(([x, y]) => key(x, y)));
      const prev = new Map([[key(hx, hy), null]]); const q = [[hx, hy]];
      let found = null;
      while (q.length) {
        const [x, y] = q.shift();
        if (x === s.food[0] && y === s.food[1]) { found = [x, y]; break; }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = key(nx, ny);
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh || blocked.has(k) || prev.has(k)) continue;
          prev.set(k, [x, y]); q.push([nx, ny]);
        }
      }
      if (found) {
        let cur = found, back = prev.get(key(...cur));
        while (back && !(back[0] === hx && back[1] === hy)) { cur = back; back = prev.get(key(...cur)); }
        return [cur[0] - hx, cur[1] - hy];
      }
      for (const d of [s.dir, [1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nx = hx + d[0], ny = hy + d[1];
        if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && !blocked.has(key(nx, ny))) return d;
      }
      return s.dir;
    };
    const stepT = 0.07;
    advance(s, t, stepT, () => {
      if (s.dead > 0) { s.dead -= stepT; if (s.dead <= 0) reset(); return; }
      s.dir = think();
      const [hx, hy] = s.body[0];
      const n = [hx + s.dir[0], hy + s.dir[1]];
      if (n[0] < 0 || n[1] < 0 || n[0] >= gw || n[1] >= gh || s.body.slice(0, -1).some(([x, y]) => x === n[0] && y === n[1])) { s.dead = 1.5; return; }
      s.body.unshift(n);
      if (n[0] === s.food[0] && n[1] === s.food[1]) { s.score += 10; if (s.body.length > gw * gh * 0.6) { s.dead = 1.5; } else placeFood(); }
      else s.body.pop();
    });
    ctx.fillStyle = '#020a04'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(60,255,120,0.06)'; ctx.lineWidth = 1;
    ctx.beginPath(); for (let x = 0; x <= gw; x++) { ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + gh * cell); } for (let y = 0; y <= gh; y++) { ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + gw * cell, oy + y * cell); } ctx.stroke();
    const flash = s.dead > 0 && Math.floor(s.dead * 8) % 2;
    s.body.forEach(([x, y], i) => {
      const l = 70 - 35 * (i / s.body.length);
      ctx.fillStyle = flash ? '#ff4d4d' : `hsl(${135 + i * 0.8},100%,${l}%)`;
      ctx.fillRect(ox + x * cell + 1, oy + y * cell + 1, cell - 2, cell - 2);
    });
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, ox + (s.food[0] + 0.5) * cell, oy + (s.food[1] + 0.5) * cell, cell * 0.35 * (1 + 0.15 * Math.sin(t * 8)), '#ff3b6b', 1);
    ctx.globalCompositeOperation = 'source-over';
    pixelText(ctx, `${s.score}`, w - cell, cell * 0.8, Math.max(1, m / 200), '#7dff9a', 'right');
    crt(ctx, w, h, p);
  }, true, { params: [{ key: 'size', label: 'Grid size', type: 'number', min: 10, max: 40, step: 1, default: 18 }, CRT_PARAM] });

  // ------------------------------------------------------------- Neon paddle rally
  def('arc-rally', 'Neon paddle rally (auto-play)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const s = sim(`rally|${info.index}`, w, h, () => ({ bx: null, sl: 0, sr: 0, trail: [] }));
    const pr = { h: h * 0.2, w: m * 0.02 }, br = m * 0.015;
    const serve = (dir) => { s.bx = w / 2; s.by = h / 2; s.speed = Math.hypot(w, h) * 0.35; const a = (Math.random() - 0.5) * 0.8; s.vx = Math.cos(a) * s.speed * dir; s.vy = Math.sin(a) * s.speed; s.ly = s.ly ?? h / 2; s.ry = s.ry ?? h / 2; };
    if (s.bx == null) serve(1);
    advance(s, t, DT, (dt) => {
      s.bx += s.vx * dt; s.by += s.vy * dt;
      if (s.by < br || s.by > h - br) { s.vy = -s.vy; s.by = Math.max(br, Math.min(h - br, s.by)); }
      // AIs: each tracks the ball with limited speed and a little "personality" error
      const track = (y, side) => { const coming = side < 0 ? s.vx < 0 : s.vx > 0; const err = Math.sin(t * 0.9 + side) * pr.h * 0.45; const target = coming ? s.by + err : h / 2; return y + Math.max(-h * 0.9 * dt, Math.min(h * 0.9 * dt, target - y)); };
      s.ly = track(s.ly, -1); s.ry = track(s.ry, 1);
      const lx = m * 0.05, rx = w - m * 0.05;
      const hit = (py, dir) => { const k = (s.by - py) / (pr.h / 2); s.speed = Math.min(s.speed * 1.05, Math.hypot(w, h) * 0.9); const a = k * 0.9; s.vx = Math.cos(a) * s.speed * dir; s.vy = Math.sin(a) * s.speed; };
      if (s.vx < 0 && s.bx - br < lx + pr.w && s.bx > lx && Math.abs(s.by - s.ly) < pr.h / 2 + br) hit(s.ly, 1);
      if (s.vx > 0 && s.bx + br > rx - pr.w && s.bx < rx && Math.abs(s.by - s.ry) < pr.h / 2 + br) hit(s.ry, -1);
      if (s.bx < -br * 4) { s.sr++; serve(1); }
      if (s.bx > w + br * 4) { s.sl++; serve(-1); }
      s.trail.push([s.bx, s.by]); if (s.trail.length > 24) s.trail.shift();
    });
    const c1 = p.left || '#ff3bd4', c2 = p.right || '#3bf0ff';
    ctx.fillStyle = '#04030a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = Math.max(2, m * 0.006); ctx.setLineDash([m * 0.03, m * 0.03]);
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `200 ${Math.round(m * 0.18)}px "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = c1 + '55'; ctx.fillText(String(s.sl), w * 0.3, h * 0.06);
    ctx.fillStyle = c2 + '55'; ctx.fillText(String(s.sr), w * 0.7, h * 0.06);
    ctx.save(); ctx.shadowBlur = m * 0.04;
    ctx.shadowColor = c1; ctx.fillStyle = c1; ctx.fillRect(m * 0.05 - pr.w, s.ly - pr.h / 2, pr.w, pr.h);
    ctx.shadowColor = c2; ctx.fillStyle = c2; ctx.fillRect(w - m * 0.05, s.ry - pr.h / 2, pr.w, pr.h);
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    s.trail.forEach(([x, y], i) => glow(ctx, x, y, br * (i / s.trail.length), s.vx > 0 ? c1 : c2, i / s.trail.length * 0.5));
    glow(ctx, s.bx, s.by, br * 1.2, '#ffffff', 1);
    ctx.globalCompositeOperation = 'source-over';
  }, true, {
    params: [
      { key: 'left', label: 'Left player color', type: 'color', default: '#ff3bd4' },
      { key: 'right', label: 'Right player color', type: 'color', default: '#3bf0ff' },
    ],
  });

  // ------------------------------------------------------------- Pixel runner (platformer)
  const BOT = [ // an original little robot, 2 running frames
    ['..aaaa..', '.abbbba.', '.bcbbcb.', '.bbbbbb.', '..dddd..', '.dddddd.', 'e.dddd.e', '..d..d..', '.d....d.'],
    ['..aaaa..', '.abbbba.', '.bcbbcb.', '.bbbbbb.', '..dddd..', '.dddddd.', 'e.dddd.e', '...dd...', '...dd...'],
  ];
  const BOT_PAL = { a: '#ffcc33', b: '#d8e4f0', c: '#1a1a2e', d: '#4d8dff', e: '#ff5a5a' };
  def('arc-runner', 'Pixel platform runner', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const px = Math.max(2, Math.round(h / 90));           // one "pixel" in screen px
    const tile = px * 8;
    const ground = h - tile * 2;
    const speed = tile * 5;                               // tiles per second * tile
    const scroll = t * speed;
    // level: segments of 1 tile; gaps where hash says so (never two in a row, never at start)
    const isGap = (i) => i > 4 && hash(i * 3.71) > 0.86 && !(hash((i - 1) * 3.71) > 0.86);
    const platAt = (i) => (hash(i * 9.13) > 0.8 ? 3 + Math.floor(hash(i * 2.2) * 2) : 0); // floating blocks
    // sky + parallax hills
    ctx.drawImage(cached(`runner-sky|${p.world}`, w, h, (g) => {
      const night = p.world === 'night';
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, night ? '#0a0a2a' : '#5ab8ff'); sky.addColorStop(1, night ? '#3a1a5a' : '#bfe8ff');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      if (night) { g.fillStyle = '#fff'; for (let i = 0; i < 80; i++) g.fillRect(Math.floor(hash(i) * w / px) * px, Math.floor(hash(i * 3) * h * 0.6 / px) * px, px, px); }
    }), 0, 0);
    const hillCol = p.world === 'night' ? ['#2a1a4a', '#1a1030'] : ['#7fd0a0', '#4fb070'];
    [0.2, 0.45].forEach((f, li) => {
      ctx.fillStyle = hillCol[li];
      const off = (scroll * f) % (tile * 16);
      for (let x = -tile * 16; x < w + tile * 16; x += px * 2) {
        const X = x - off;
        const hh = (Math.sin((x) / (tile * 5) + li * 2) * 0.5 + 0.5) * tile * (3 + li * 2) + tile;
        ctx.fillRect(Math.round(X / px) * px, Math.round((ground - hh) / px) * px, px * 2, hh + tile);
      }
    });
    // ground tiles
    const first = Math.floor(scroll / tile) - 1;
    for (let i = first; i < first + Math.ceil(w / tile) + 3; i++) {
      const x = i * tile - scroll;
      if (!isGap(i)) {
        ctx.fillStyle = p.world === 'night' ? '#5a3a2a' : '#8a5a2a'; ctx.fillRect(x, ground, tile, h - ground);
        ctx.fillStyle = p.world === 'night' ? '#3aa050' : '#4fd060'; ctx.fillRect(x, ground, tile, px * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(x + px * 2, ground + px * 4, px * 2, px * 2);
      }
      const pl = platAt(i);
      if (pl) { ctx.fillStyle = '#c8763a'; ctx.fillRect(x, ground - pl * tile, tile, tile); ctx.fillStyle = '#e8a05a'; ctx.fillRect(x, ground - pl * tile, tile, px); ctx.strokeStyle = '#7a3a1a'; ctx.lineWidth = px * 0.5; ctx.strokeRect(x + px / 2, ground - pl * tile + px / 2, tile - px, tile - px); }
      // coins above gaps and platforms
      if (isGap(i) || pl) {
        const cy = ground - (pl ? pl + 1.2 : 2.6) * tile, cx = x + tile / 2;
        const heroX = w * 0.3 + scroll;
        if (i * tile + tile / 2 > heroX - tile * 0.2) { // not yet collected
          const sq = Math.abs(Math.cos(t * 5 + i));
          ctx.fillStyle = '#ffd23b'; ctx.fillRect(cx - tile * 0.25 * sq, cy - tile * 0.3, tile * 0.5 * sq + 1, tile * 0.6);
        }
      }
    }
    // hero: runs at 30% of the width, jumps over gaps (stateless parabola between take-off and landing)
    const heroWorld = w * 0.3 + scroll;
    const ti = Math.floor(heroWorld / tile);
    let y = ground - BOT[0].length * px;
    for (let i = ti - 3; i <= ti + 3; i++) {
      if (!isGap(i)) continue;
      const x0 = (i - 1.2) * tile, x1 = (i + 2.0) * tile;
      if (heroWorld > x0 && heroWorld < x1) { const u = (heroWorld - x0) / (x1 - x0); y -= Math.sin(u * Math.PI) * tile * 2.4; }
    }
    const airborne = y < ground - BOT[0].length * px - 1;
    sprite(ctx, BOT[airborne ? 0 : Math.floor(t * 10) % 2], BOT_PAL, w * 0.3 - 4 * px, y, px);
    pixelText(ctx, `${p.title || 'GO!'}`, w / 2, tile, px, '#ffffff');
    crt(ctx, w, h, p);
  }, true, {
    params: [
      { key: 'world', label: 'World', type: 'select', default: 'day', options: [['day', 'Sunny day'], ['night', 'Night']] },
      { key: 'title', label: 'Text at top', type: 'text', default: 'GO!' },
      { ...CRT_PARAM, default: 'off' },
    ],
  });

  // ------------------------------------------------------------- Space shooter
  const SHIP = ['...a...', '..aba..', '..aba..', '.aaaaa.', 'aacacaa', 'a.ddd.a'];
  const SHIP_PAL = { a: '#d8e4f0', b: '#3bc8ff', c: '#ff5a5a', d: '#ffb020' };
  const DRONES = [
    ['.a...a.', '..aaa..', '.abcba.', 'aaaaaaa', 'a.a.a.a'],
    ['..aaa..', '.aabaa.', 'aacacaa', '.aaaaa.', '..a.a..'],
    ['a.....a', '.aa.aa.', '..aba..', '.aa.aa.', 'a.....a'],
  ];
  const DRONE_PALS = [{ a: '#ff3bd4', b: '#ffffff', c: '#3bf0ff' }, { a: '#5bff7a', b: '#111', c: '#ffd23b' }, { a: '#ff8a3b', b: '#ffffff', c: '#111' }];
  def('arc-shooter', 'Space shooter (auto-play)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    const px = Math.max(2, Math.round(m / 110));
    const s = sim(`shoot|${info.index}`, w, h, () => ({ foes: [], shots: [], booms: [], sx: w / 2, cool: 0, spawn: 0, score: 0 }));
    advance(s, t, DT, (dt) => {
      s.spawn -= dt;
      if (s.spawn <= 0 && s.foes.length < 9) {
        s.spawn = 0.5 + Math.random() * 0.6;
        const k = Math.floor(Math.random() * 3);
        s.foes.push({ k, x0: w * (0.1 + 0.8 * Math.random()), y: -px * 6, amp: w * (0.05 + 0.15 * Math.random()), f: 0.8 + Math.random(), ph: Math.random() * TAU, vy: h * (0.08 + 0.08 * Math.random()), age: 0 });
      }
      for (const f of s.foes) { f.age += dt; f.y += f.vy * dt; f.x = f.x0 + Math.sin(f.age * f.f + f.ph) * f.amp; }
      s.foes = s.foes.filter((f) => f.y < h + px * 8);
      // ship AI: drift under the lowest enemy and shoot when lined up
      const target = s.foes.reduce((a, f) => (!a || f.y > a.y ? f : a), null);
      const tx = target ? target.x : w / 2 + Math.sin(t) * w * 0.2;
      s.sx += Math.max(-w * 0.8 * dt, Math.min(w * 0.8 * dt, tx - s.sx));
      s.cool -= dt;
      if (s.cool <= 0 && target && Math.abs(target.x - s.sx) < px * 8) { s.shots.push({ x: s.sx, y: h - px * 10 }); s.cool = 0.18; }
      for (const b of s.shots) b.y -= h * 1.4 * dt;
      for (const b of s.shots) for (const f of s.foes) {
        if (!f.dead && Math.abs(b.x - f.x) < px * 4 && Math.abs(b.y - f.y) < px * 4) { f.dead = true; b.dead = true; s.score += 50; s.booms.push({ x: f.x, y: f.y, age: 0, col: DRONE_PALS[f.k].a }); }
      }
      s.foes = s.foes.filter((f) => !f.dead); s.shots = s.shots.filter((b) => !b.dead && b.y > -20);
      for (const e of s.booms) e.age += dt; s.booms = s.booms.filter((e) => e.age < 0.6);
    });
    ctx.fillStyle = '#000006'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { // scrolling starfield, 3 speeds
      const sp = 0.03 + 0.06 * (i % 3);
      ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.25 * (i % 3)})`;
      ctx.fillRect(hash(i * 3.3) * w, fract(hash(i * 7.1) + t * sp) * h, px * 0.6, px * (0.6 + (i % 3) * 0.6));
    }
    for (const f of s.foes) sprite(ctx, DRONES[f.k], DRONE_PALS[f.k], f.x - 3.5 * px, f.y - 2.5 * px, px);
    ctx.fillStyle = '#ffe14d'; for (const b of s.shots) ctx.fillRect(b.x - px / 2, b.y, px, px * 3);
    ctx.globalCompositeOperation = 'lighter';
    for (const e of s.booms) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; const r = e.age * m * 0.15; glow(ctx, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, px * 0.8, e.col, 1 - e.age / 0.6); }
    ctx.globalCompositeOperation = 'source-over';
    sprite(ctx, SHIP, SHIP_PAL, s.sx - 3.5 * px, h - px * 9, px);
    if (Math.floor(t * 12) % 2) { ctx.fillStyle = '#ff8a3b'; ctx.fillRect(s.sx - px / 2, h - px * 3, px, px * 1.5); }
    pixelText(ctx, `${String(s.score).padStart(6, '0')}`, px * 3, px * 4, Math.max(1, px / 2), '#ffffff', 'left');
    crt(ctx, w, h, p);
  }, true, { params: [CRT_PARAM] });

  // ------------------------------------------------------------- Arcade marquee / attract screen
  def('arc-marquee', 'Arcade attract screen', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const m = Math.min(w, h);
    ctx.fillStyle = '#05010f'; ctx.fillRect(0, 0, w, h);
    // perspective grid floor
    const hor = h * 0.62;
    ctx.strokeStyle = 'rgba(255,60,200,0.5)'; ctx.lineWidth = Math.max(1, m * 0.003);
    for (let k = 0; k < 12; k++) { const z = fract(k / 12 + t * 0.15); const y = hor + (h - hor) * z * z; ctx.globalAlpha = z; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (let k = -10; k <= 10; k++) { ctx.beginPath(); ctx.moveTo(w / 2 + k * w * 0.02, hor); ctx.lineTo(w / 2 + k * w * 0.15, h); ctx.stroke(); }
    const title = (p.title || 'GAME ROOM').toUpperCase();
    const px = Math.max(2, Math.min(w / ((title.length * 6) + 4), h / 40));
    const hue = (t * 60) % 360;
    pixelText(ctx, title, w / 2 + px * 0.6, h * 0.2 + px * 0.6, px, '#000000');
    pixelText(ctx, title, w / 2, h * 0.2, px, hueHex(hue, 1, 0.6));
    const mode = Math.floor(t / 6) % 2;
    const small = Math.max(1, px * 0.4);
    if (mode === 0) {
      const scores = (p.scores || 'ACE 99950,MAX 87210,ZOE 76400,KAI 65110,SAM 52000').split(',').slice(0, 6);
      // fit the table between the title and the blinking line
      const gap = Math.min(small * 13, (h * 0.42) / (scores.length + 1));
      const sz = Math.min(small, gap / 13);
      pixelText(ctx, 'HIGH SCORES', w / 2, h * 0.36, sz, '#ffd23b');
      scores.forEach((line, i) => pixelText(ctx, `${i + 1}. ${line.trim()}`, w / 2, h * 0.36 + (i + 1) * gap, sz, i === 0 ? '#ffffff' : '#9fd0ff'));
    } else {
      for (let i = 0; i < 3; i++) {
        const x = fract(t * 0.12 + i / 3) * (w + px * 20) - px * 10;
        sprite(ctx, DRONES[i], DRONE_PALS[i], x, h * 0.42 + Math.sin(t * 3 + i) * px * 3, small * 1.6);
      }
      sprite(ctx, BOT[Math.floor(t * 10) % 2], BOT_PAL, fract(t * 0.12 + 0.5) * (w + px * 20) - px * 10 - px * 6, h * 0.5, small * 1.6);
    }
    if (Math.floor(t * 1.6) % 2) pixelText(ctx, p.blink || 'INSERT COIN', w / 2, h * 0.88, small * 1.3, '#ffffff');
    crt(ctx, w, h, p);
  }, true, {
    params: [
      { key: 'title', label: 'Title', type: 'text', default: 'GAME ROOM' },
      { key: 'blink', label: 'Blinking line', type: 'text', default: 'INSERT COIN' },
      { key: 'scores', label: 'High scores (comma separated)', type: 'text', default: 'ACE 99950,MAX 87210,ZOE 76400,KAI 65110,SAM 52000' },
      CRT_PARAM,
    ],
  });
})();

'use strict';
// Photo slideshow content: plays a folder of pictures on a surface.
// Layouts: one photo (with Ken Burns zoom / fade / cut), a 2×2 grid, or scattered polaroids.
// Several surfaces using the same folder show *different* photos at the same time.
(function () {
  const MAX_SIDE = 1280;     // photos are decoded once and shrunk to this (the projector is 1280×720)
  const KEEP = 40;           // decoded photos kept in memory
  const FADE = 1.2;          // seconds

  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

  class PhotoCache {
    constructor() { this.map = new Map(); this.version = 0; }
    // Returns a drawable (ImageBitmap) or null while loading. Starts loading on first ask.
    get(url) {
      let e = this.map.get(url);
      if (e) { e.used = performance.now(); return e.bmp; }
      e = { bmp: null, failed: false, used: performance.now() };
      this.map.set(url, e);
      const img = new Image();
      img.decoding = 'async';
      img.onload = async () => {
        try {
          const s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
          e.bmp = await createImageBitmap(img, {
            resizeWidth: Math.max(1, Math.round(img.naturalWidth * s)),
            resizeHeight: Math.max(1, Math.round(img.naturalHeight * s)),
            resizeQuality: 'high', imageOrientation: 'from-image',
          });
        } catch { e.failed = true; }
        img.src = '';
        this.version++;
        this.trim();
      };
      img.onerror = () => { e.failed = true; this.version++; };
      img.src = url;
      return null;
    }
    failed(url) { const e = this.map.get(url); return !!(e && e.failed); }
    trim() {
      if (this.map.size <= KEEP) return;
      const old = [...this.map].filter(([, e]) => e.bmp || e.failed).sort((a, b) => a[1].used - b[1].used);
      for (const [url, e] of old.slice(0, this.map.size - KEEP)) { if (e.bmp) e.bmp.close(); this.map.delete(url); }
    }
  }

  // Deterministic shuffle per folder so every window (editor + projector) agrees on the order.
  const orders = new Map();
  function ordered(c) {
    const files = c.files || [];
    if (c.order !== 'shuffle') return files;
    const key = `${c.folder}|${files.length}`;
    let o = orders.get(key);
    if (!o) {
      o = files.map((f, i) => [hash(i * 7.31 + files.length), f]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      orders.set(key, o);
      if (orders.size > 20) orders.delete(orders.keys().next().value);
    }
    return o;
  }

  function drawPhoto(ctx, bmp, x, y, w, h, fit, zoom = 1, panX = 0, panY = 0) {
    const sw = bmp.width, sh = bmp.height;
    if (fit === 'stretch') { ctx.drawImage(bmp, x, y, w, h); return; }
    const s = (fit === 'contain' ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh)) * zoom;
    const dw = sw * s, dh = sh * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(bmp, x + (w - dw) / 2 + panX * (dw - w) / 2, y + (h - dh) / 2 + panY * (dh - h) / 2, dw, dh);
    ctx.restore();
  }

  function message(ctx, w, h, text) {
    ctx.fillStyle = '#888';
    ctx.font = `600 ${Math.round(Math.min(w, h) * 0.06)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
  }

  class Slideshow {
    constructor() { this.cache = new PhotoCache(); }

    // A "slot" is one picture position that changes over time (a surface, a grid cell, a polaroid).
    // Slot n of surface `index` shows photos index*slots+n, then advances by count*slots, so all
    // positions on all surfaces show different photos.
    pick(list, c, slotId, slotsPerSurface, index, count, k) {
      const spread = c.spread !== 'same';
      const stride = (spread ? count : 1) * slotsPerSurface;
      const base = (spread ? index : 0) * slotsPerSurface + slotId;
      const n = ((base + k * stride) % list.length + list.length) % list.length;
      return list[n];
    }

    // Draw photo for (slot, k) with fallbacks while it loads; returns the bitmap or null.
    photo(url, nextUrl) {
      const bmp = this.cache.get(url);
      if (nextUrl) this.cache.get(nextUrl); // preload the next one
      return bmp;
    }

    draw(ctx, w, h, t, c, index = 0, count = 1) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      const list = ordered(c);
      if (!list.length) return message(ctx, w, h, c.folder ? 'No photos in folder' : 'Choose a photo folder');
      const layout = c.layout || 'single';
      if (layout === 'grid') return this.grid(ctx, w, h, t, c, list, index, count);
      if (layout === 'polaroids') return this.polaroids(ctx, w, h, t, c, list, index, count);
      this.single(ctx, 0, 0, w, h, t, c, list, 0, 1, index, count, 0);
    }

    // One changing picture inside a rectangle. phase offsets the timing (for grids / surfaces).
    single(ctx, x, y, w, h, t, c, list, slotId, slots, index, count, phase) {
      const dur = Math.max(2, +c.seconds || 8);
      const offset = (c.spread !== 'same' ? index * 0.37 : 0) + phase;
      const pos = t / dur + offset;
      const k = Math.floor(pos), into = (pos - k) * dur;
      const url = this.pick(list, c, slotId, slots, index, count, k);
      const prevUrl = this.pick(list, c, slotId, slots, index, count, k - 1);
      const nextUrl = this.pick(list, c, slotId, slots, index, count, k + 1);
      const cur = this.photo(url, nextUrl);
      const prev = this.cache.get(prevUrl);
      const fit = c.fit || 'cover';
      const kb = c.transition === 'kenburns';
      const draw = (bmp, kk, local) => {
        if (!bmp) return;
        if (!kb) { drawPhoto(ctx, bmp, x, y, w, h, fit); return; }
        const u = Math.min(1.3, (local + FADE) / (dur + FADE));        // 0..1 over the photo's life
        const zIn = hash(kk * 3.1 + slotId) > 0.5;
        const zoom = zIn ? 1 + 0.12 * u : 1.12 - 0.12 * u;
        const px = (hash(kk * 5.7 + slotId) - 0.5) * 1.6 * (zIn ? u : 1 - u);
        const py = (hash(kk * 9.3 + slotId) - 0.5) * 1.6 * (zIn ? u : 1 - u);
        drawPhoto(ctx, bmp, x, y, w, h, fit === 'contain' ? 'contain' : 'cover', zoom, px, py);
      };
      const fading = c.transition !== 'cut' && into < FADE && prev;
      if (fading) draw(prev, k - 1, into + dur);
      if (cur) {
        ctx.globalAlpha = fading ? ease(into / FADE) : 1;
        draw(cur, k, into);
        ctx.globalAlpha = 1;
      } else if (!fading && !this.cache.failed(url) && !prev) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); message(ctx, w, h, 'Loading…'); ctx.restore();
      }
    }

    grid(ctx, w, h, t, c, list, index, count) {
      const gap = Math.max(2, Math.min(w, h) * 0.015);
      const cw = (w - gap) / 2, ch = (h - gap) / 2;
      for (let i = 0; i < 4; i++) {
        const cx = (i % 2) * (cw + gap), cy = Math.floor(i / 2) * (ch + gap);
        this.single(ctx, cx, cy, cw, ch, t, c, list, i, 4, index, count, i * 0.25); // cells change one after another
      }
    }

    polaroids(ctx, w, h, t, c, list, index, count) {
      // background: dark wood-ish or plain black
      const dur = Math.max(2, +c.seconds || 8);
      const N = 5;                       // prints on the surface at once
      const life = dur * N;              // each print stays for N photo-changes
      const m = Math.min(w, h);
      const prints = [];
      for (let s = 0; s < N; s++) {
        const pos = t / life + s / N + (c.spread !== 'same' ? index * 0.13 : 0);
        const k = Math.floor(pos), u = pos - k;
        prints.push({ s, k, u, born: pos });
      }
      prints.sort((a, b) => (a.u > b.u ? -1 : 1)); // oldest first (drawn underneath)
      for (const { s, k, u } of prints) {
        const url = this.pick(list, c, s, N, index, count, k);
        this.cache.get(this.pick(list, c, s, N, index, count, k + 1));
        const bmp = this.cache.get(url);
        if (!bmp) continue;
        const id = k * N + s + index * 1000;
        const size = m * (0.5 + 0.12 * hash(id * 1.3));
        const ar = bmp.width / bmp.height;
        const pw = ar >= 1 ? size : size * ar, ph = ar >= 1 ? size / ar : size;
        const border = size * 0.05;
        const x = w * (0.2 + 0.6 * hash(id * 2.7)), y = h * (0.22 + 0.5 * hash(id * 4.1));
        const rot = (hash(id * 6.6) - 0.5) * 0.5;
        // drop in during the first 10% of its life, fade out at the end
        const drop = ease(u / 0.06);
        const alpha = Math.min(1, u / 0.03) * (1 - ease((u - 0.92) / 0.08));
        const scale = 1.6 - 0.6 * drop;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(rot + (1 - drop) * 0.4);
        ctx.scale(scale, scale);
        ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = size * 0.06; ctx.shadowOffsetY = size * 0.02 * scale;
        ctx.fillStyle = '#f7f5ef';
        ctx.fillRect(-pw / 2 - border, -ph / 2 - border, pw + border * 2, ph + border * 3.2);
        ctx.shadowColor = 'transparent';
        ctx.drawImage(bmp, -pw / 2, -ph / 2, pw, ph);
        ctx.restore();
      }
    }
  }

  window.Mapper.Slideshow = Slideshow;
})();

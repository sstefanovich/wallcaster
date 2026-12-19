'use strict';
// Shared mapping renderer used by both the editor preview and the projector output.
// Each surface is a quad; its content is drawn into an offscreen canvas, uploaded
// as a texture and projected with a true perspective (homography) warp in the
// fragment shader. Masks and guides are drawn on a 2D overlay canvas above.
(function () {
  const { CONTENT, CORNER_COLORS } = window.Mapper;

  const VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
  const FS = `
    precision highp float;
    uniform sampler2D tex;
    uniform mat3 inv;
    uniform vec2 canvasSize;
    uniform vec2 outSize;
    uniform float opacity;
    uniform float brightness;
    uniform float feather;
    uniform float span;      // 1 = joined surface: sample the group's shared image
    uniform vec2 spanMin;    // group bounding box in output pixels
    uniform vec2 spanSize;
    void main() {
      vec2 p = vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) / canvasSize * outSize;
      vec3 q = inv * vec3(p, 1.0);
      if (q.z <= 0.0) discard;
      vec2 uv = q.xy / q.z;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
      vec2 st = span > 0.5 ? (p - spanMin) / spanSize : uv;
      vec4 tx = texture2D(tex, st);
      vec3 c = tx.rgb * brightness;
      float a = opacity * tx.a;
      if (feather > 0.0) {
        float e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        a *= smoothstep(0.0, feather, e);
      }
      gl_FragColor = vec4(c * a, a);
    }`;

  // Maps the unit square (0,0)(1,0)(1,1)(0,1) onto quad corners TL,TR,BR,BL. Row-major 3x3.
  function homography(c) {
    const [x0, y0] = c[0], [x1, y1] = c[1], [x2, y2] = c[2], [x3, y3] = c[3];
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let g = 0, h = 0;
    if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
      const den = dx1 * dy2 - dx2 * dy1;
      if (Math.abs(den) < 1e-12) return null;
      g = (dx3 * dy2 - dx2 * dy3) / den;
      h = (dx1 * dy3 - dx3 * dy1) / den;
    }
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0,
      y1 - y0 + g * y1, y3 - y0 + h * y3, y0,
      g, h, 1];
  }

  function inv3(m) {
    if (!m) return null;
    const [a, b, c, d, e, f, g, h, i] = m;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-12) return null;
    return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
      B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
      C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
  }

  const colMajor = (m) => new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);

  // Offscreen content resolution that follows the quad's on-screen aspect ratio.
  function contentSize(c) {
    const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const wd = (d(c[0], c[1]) + d(c[3], c[2])) / 2;
    const ht = (d(c[0], c[3]) + d(c[1], c[2])) / 2;
    const asp = Math.max(0.1, Math.min(10, ht > 1 ? wd / ht : 1));
    const MAX = 1024;
    const w = asp >= 1 ? MAX : MAX * asp;
    const h = asp >= 1 ? MAX / asp : MAX;
    const q = (v) => Math.max(16, Math.round(v / 8) * 8);
    return [q(w), q(h)];
  }

  function drawMedia(ctx, el, w, h, fit, kind) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const msg = (text, color) => {
      ctx.fillStyle = color; ctx.font = `600 ${Math.round(Math.min(w, h) * 0.06)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, h / 2);
    };
    if (!el) return msg('No file', '#888');
    if (el.dataset.error) return msg('File not found', '#ff5a5a');
    const sw = kind === 'video' ? el.videoWidth : el.naturalWidth;
    const sh = kind === 'video' ? el.videoHeight : el.naturalHeight;
    const ready = kind === 'video' ? el.readyState >= 2 : el.complete;
    if (!ready || !sw || !sh) return msg('Loading…', '#888');
    if (fit === 'stretch') { ctx.drawImage(el, 0, 0, w, h); return; }
    const s = fit === 'contain' ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh);
    const dw = sw * s, dh = sh * s;
    ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  function pathPoly(ctx, pts, sx, sy) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * sx, y * sy) : ctx.moveTo(x * sx, y * sy)));
    ctx.closePath();
  }

  // Masks (always) + guides (editor always, projector when showGuides is on).
  function drawOverlay(ctx, s, sel, W, H, mode) {
    if (s.globalPattern) return;
    const sx = W / s.output.width, sy = H / s.output.height;
    const dpr = window.devicePixelRatio || 1;
    const u = mode === 'editor' ? dpr : Math.max(1, W / 1280);

    for (const L of s.layers) {
      if (L.kind !== 'mask' || !L.visible || L.points.length < 3) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); // masks only black out the projection itself
      if (L.feather > 0) ctx.filter = `blur(${L.feather * sx}px)`;
      ctx.beginPath();
      if (L.invert) ctx.rect(-W, -H, W * 3, H * 3);
      pathPoly(ctx, L.points, sx, sy);
      ctx.fillStyle = '#000';
      ctx.fill(L.invert ? 'evenodd' : 'nonzero');
      ctx.restore();
    }

    const guides = mode === 'editor' || s.showGuides;
    if (!guides) return;

    for (const L of s.layers) {
      const isSel = sel && sel.id === L.id;
      if (!L.visible && !isSel && mode !== 'editor') continue;
      const pts = L.kind === 'quad' ? L.corners : L.points;
      ctx.save();
      ctx.globalAlpha = L.visible ? 1 : 0.35;
      ctx.setLineDash(L.kind === 'mask' ? [6 * u, 4 * u] : []);
      ctx.strokeStyle = L.kind === 'mask' ? '#ff3df0' : L.color;
      ctx.lineWidth = (isSel ? 2.5 : 1.25) * u;
      ctx.beginPath(); pathPoly(ctx, pts, sx, sy); ctx.stroke();
      ctx.setLineDash([]);

      // name tag next to first point
      ctx.font = `600 ${Math.round(11 * u)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      const [lx, ly] = pts[0];
      const tw = ctx.measureText(L.name).width;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(lx * sx + 6 * u, ly * sy - 18 * u, tw + 8 * u, 15 * u);
      ctx.fillStyle = L.kind === 'mask' ? '#ff9ff7' : L.color;
      ctx.fillText(L.name, lx * sx + 10 * u, ly * sy - 4 * u);

      if (isSel) {
        const r = 7 * u;
        pts.forEach(([x, y], i) => {
          const active = sel.point === i;
          ctx.beginPath(); ctx.arc(x * sx, y * sy, active ? r * 1.35 : r, 0, Math.PI * 2);
          ctx.fillStyle = L.kind === 'quad' ? CORNER_COLORS[i] : '#ff3df0';
          ctx.fill();
          ctx.lineWidth = (active ? 2.5 : 1.5) * u; ctx.strokeStyle = '#fff'; ctx.stroke();
          if (L.kind === 'quad') {
            ctx.fillStyle = '#000'; ctx.font = `700 ${Math.round(9 * u)}px "Segoe UI", sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), x * sx, y * sy + 0.5 * u);
          }
        });
        // linked corners (touching another surface's corner): a dashed white ring
        if (s.linkCorners) {
          pts.forEach(([x, y]) => {
            const linked = s.layers.some((o) => o !== L && o.visible && !o.locked
              && (o.kind === 'quad' ? o.corners : o.points).some(([qx, qy]) => Math.hypot((qx - x) * sx, (qy - y) * sy) <= 4 * u));
            if (!linked) return;
            ctx.save();
            ctx.setLineDash([3 * u, 2.5 * u]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * u;
            ctx.beginPath(); ctx.arc(x * sx, y * sy, r * 1.9, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          });
        }
        if (sel.point != null && pts[sel.point]) {
          const [px, py] = pts[sel.point];
          ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
          ctx.setLineDash([4 * u, 4 * u]);
          ctx.beginPath();
          ctx.moveTo(Math.round(px * sx) + 0.5, 0); ctx.lineTo(Math.round(px * sx) + 0.5, H);
          ctx.moveTo(0, Math.round(py * sy) + 0.5); ctx.lineTo(W, Math.round(py * sy) + 0.5);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  class Renderer {
    constructor(glCanvas, overlayCanvas, mode) {
      this.c = glCanvas;
      this.o = overlayCanvas;
      this.octx = overlayCanvas.getContext('2d');
      this.mode = mode;
      this.state = null;
      this.sel = {};
      this.slots = new Map();
      this.media = new Map();
      this.mediaVersion = 0;
      this.slideshow = new window.Mapper.Slideshow();

      const gl = this.gl = glCanvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: true });
      if (!gl) throw new Error('WebGL is not available');
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = this.prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      this.loc = {};
      for (const n of ['tex', 'inv', 'canvasSize', 'outSize', 'opacity', 'brightness', 'feather', 'span', 'spanMin', 'spanSize']) {
        this.loc[n] = gl.getUniformLocation(prog, n);
      }
      this.aLoc = gl.getAttribLocation(prog, 'a');
      this.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    }

    resize() {
      if (this.fixedSize) { // off-screen rendering (video recording) at an exact size
        const [fw, fh] = this.fixedSize;
        if (this.c.width !== fw || this.c.height !== fh) { this.c.width = fw; this.c.height = fh; }
        if (this.o.width !== fw || this.o.height !== fh) { this.o.width = fw; this.o.height = fh; }
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      let w = Math.max(1, Math.round(this.c.clientWidth * dpr));
      let h = Math.max(1, Math.round(this.c.clientHeight * dpr));
      // when the editor is zoomed in, cap the WebGL backing size (the overlay stays full resolution)
      const cap = 4096 / Math.max(w, h);
      if (cap < 1) { w = Math.round(w * cap); h = Math.round(h * cap); }
      if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
      // In the editor the overlay is larger than the projection (a grab margin around it).
      const ow = Math.max(1, Math.round(this.o.clientWidth * dpr));
      const oh = Math.max(1, Math.round(this.o.clientHeight * dpr));
      if (this.o.width !== ow || this.o.height !== oh) { this.o.width = ow; this.o.height = oh; }
    }

    getMedia(kind, url) {
      if (!url) return null;
      let el = this.media.get(url);
      if (el) return el;
      const bump = () => { this.mediaVersion++; };
      if (kind === 'video') {
        el = document.createElement('video');
        el.muted = true; el.loop = true; el.playsInline = true; el.preload = 'auto';
        el.addEventListener('loadeddata', bump);
        el.addEventListener('error', () => { el.dataset.error = '1'; bump(); });
        el.src = url;
        el.play().catch(() => {});
      } else {
        el = new Image();
        el.onload = bump;
        el.onerror = () => { el.dataset.error = '1'; bump(); };
        el.src = url;
      }
      this.media.set(url, el);
      return el;
    }

    collectGarbage(layers) {
      const ids = new Set(layers.map((L) => L.id));
      for (const [id, slot] of this.slots) {
        if (!ids.has(id)) { this.gl.deleteTexture(slot.tex); this.slots.delete(id); }
      }
      const urls = new Set(layers.map((L) => L.content && L.content.url).filter(Boolean));
      for (const [url, el] of this.media) {
        if (urls.has(url)) continue;
        if (el.tagName === 'VIDEO') { el.pause(); el.removeAttribute('src'); el.load(); }
        this.media.delete(url);
      }
    }

    updateSlot(L, index, t, count = 1) {
      const gl = this.gl;
      let slot = this.slots.get(L.id);
      if (!slot) {
        const canvas = document.createElement('canvas');
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        slot = { canvas, ctx: canvas.getContext('2d'), tex, key: '' };
        this.slots.set(L.id, slot);
      }
      const [w, h] = L.fixedSize || contentSize(L.corners);
      const c = L.content || { type: 'pattern', id: 'grid' };
      let key, animated = false, def = null, el = null;
      if (c.type === 'image' || c.type === 'video') {
        el = this.getMedia(c.type, c.url);
        animated = c.type === 'video';
        key = `${c.type}|${c.url}|${c.fit}|${this.mediaVersion}`;
      } else if (c.type === 'slideshow') {
        animated = true;
        key = 'slideshow';
      } else {
        def = CONTENT[c.id] || CONTENT.grid;
        animated = def.animated;
        key = `p|${def.id}|${L.color}|${L.name}|${index}|${JSON.stringify(c.params || {})}`;
      }
      // framing: zoom / move / rotate the content inside its surface
      const cr = L.crop && (L.crop.zoom !== 1 || L.crop.x || L.crop.y || L.crop.rot) ? L.crop : null;
      key += `|${w}x${h}${cr ? `|${cr.zoom},${cr.x},${cr.y},${cr.rot}` : ''}`;
      if (key !== slot.key || animated) {
        if (slot.canvas.width !== w || slot.canvas.height !== h) { slot.canvas.width = w; slot.canvas.height = h; }
        const ctx = slot.ctx;
        ctx.clearRect(0, 0, w, h); // content may leave areas transparent
        ctx.save();
        if (cr) {
          ctx.translate(w / 2 + (cr.x || 0) * w, h / 2 + (cr.y || 0) * h);
          if (cr.rot) ctx.rotate(cr.rot * Math.PI / 180);
          const z = Math.max(0.05, cr.zoom || 1);
          ctx.scale(z, z);
          ctx.translate(-w / 2, -h / 2);
          ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); // content keeps its own edges when zoomed out
        }
        try {
          if (def) {
            def.draw(ctx, w, h, t / 1000, {
              label: L.name, color: L.color, index, count, params: window.Mapper.util.resolveParams(def, c.params),
            });
          }
          else if (c.type === 'slideshow') this.slideshow.draw(ctx, w, h, t / 1000, c, index, count);
          else drawMedia(ctx, el, w, h, c.fit || 'cover', c.type);
        } catch (e) { console.error(e); }
        ctx.restore();
        gl.bindTexture(gl.TEXTURE_2D, slot.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, slot.canvas);
        slot.key = key;
      }
      return slot;
    }

    frame(t) {
      this.resize();
      const gl = this.gl, s = this.state;
      const W = this.c.width, H = this.c.height;
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.octx.clearRect(0, 0, W, H);
      if (!s || !s.output) return;
      if (s.blackout && this.mode === 'output') return;

      const out = s.output;
      let layers;
      if (s.globalPattern) {
        layers = [{
          id: '__fullframe', kind: 'quad', name: `${out.width}×${out.height}`,
          corners: [[0, 0], [out.width, 0], [out.width, out.height], [0, out.height]],
          content: { type: 'pattern', id: s.globalPattern }, color: '#4cc3ff',
          opacity: 1, brightness: 1, feather: 0, visible: true,
          fixedSize: [Math.min(2048, out.width), Math.min(2048, out.height)],
        }];
      } else {
        layers = s.layers.filter((L) => L.kind === 'quad' && L.visible);
      }

      // Joined surfaces: one shared image per group, spread over the group's bounding box.
      const groups = new Map();
      for (const L of layers) {
        if (!L.group) continue;
        if (!groups.has(L.group)) groups.set(L.group, []);
        groups.get(L.group).push(L);
      }
      const spans = new Map(); // group id → { slotLayer, min, size }
      for (const [g, members] of groups) {
        if (members.length < 2) continue;
        const pts = members.flatMap((L) => L.corners);
        const x0 = Math.min(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1]));
        const x1 = Math.max(...pts.map((p) => p[0])), y1 = Math.max(...pts.map((p) => p[1]));
        const lead = members[0];
        spans.set(g, {
          min: [x0, y0], size: [Math.max(1, x1 - x0), Math.max(1, y1 - y0)],
          slotLayer: {
            ...lead, id: `group:${g}`, name: lead.name,
            corners: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
          },
        });
      }
      const slotLayerOf = (L) => (L.group && spans.has(L.group) ? spans.get(L.group).slotLayer : L);
      this.collectGarbage([...new Map(layers.map((L) => {
        const sl = slotLayerOf(L);
        return [sl.id, sl];
      })).values()]);

      gl.useProgram(this.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.enableVertexAttribArray(this.aLoc);
      gl.vertexAttribPointer(this.aLoc, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(this.loc.canvasSize, W, H);
      gl.uniform2f(this.loc.outSize, out.width, out.height);
      gl.uniform1i(this.loc.tex, 0);
      gl.activeTexture(gl.TEXTURE0);

      const updated = new Set();
      layers.forEach((L, i) => {
        const m = inv3(homography(L.corners));
        if (!m) return;
        const span = L.group && spans.get(L.group);
        const sl = slotLayerOf(L);
        // a shared group image is drawn once per frame, not once per member
        const slot = updated.has(sl.id) ? this.slots.get(sl.id) : this.updateSlot(sl, i, t, layers.length);
        updated.add(sl.id);
        gl.uniform1f(this.loc.span, span ? 1 : 0);
        if (span) {
          gl.uniform2f(this.loc.spanMin, span.min[0], span.min[1]);
          gl.uniform2f(this.loc.spanSize, span.size[0], span.size[1]);
        }
        gl.bindTexture(gl.TEXTURE_2D, slot.tex);
        gl.uniformMatrix3fv(this.loc.inv, false, colMajor(m));
        gl.uniform1f(this.loc.opacity, L.opacity ?? 1);
        gl.uniform1f(this.loc.brightness, L.brightness ?? 1);
        gl.uniform1f(this.loc.feather, L.feather ?? 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });

      const o = this.octx;
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.clearRect(0, 0, this.o.width, this.o.height);
      // guides are drawn at the projection's on-screen size (independent of the capped GL size);
      // the editor tells us where the projection sits inside its (larger) overlay
      const dpr = window.devicePixelRatio || 1;
      const OW = this.mode === 'editor' ? Math.round(this.c.clientWidth * dpr) : W;
      const OH = this.mode === 'editor' ? Math.round(this.c.clientHeight * dpr) : H;
      const off = this.overlayOffset;
      o.translate(off ? Math.round(off[0] * dpr) : Math.round((this.o.width - OW) / 2), off ? Math.round(off[1] * dpr) : Math.round((this.o.height - OH) / 2));
      drawOverlay(o, s, this.sel || {}, OW, OH, this.mode);
    }
  }

  window.Mapper.Renderer = Renderer;
})();

'use strict';
// Live info: weather, an info board (clock, date, weather, messages) and text read
// from a file that updates when the file changes. Data is fetched by the main process
// (window.api) and cached here; scenes just draw whatever is cached.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { clamp01, TAU, fontParam, font, hash } = M.fx;
  const G = 'Live info';
  const api = window.api;

  const color = (key, label, d) => ({ key, label, type: 'color', default: d });
  const rgba = (hex, a) => { const n = parseInt(String(hex).slice(1), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  function fitFont(ctx, text, fontKey, maxW, maxH, weight = '') {
    let size = maxH;
    ctx.font = font(fontKey, size, weight);
    const tw = ctx.measureText(text).width;
    if (tw > maxW) size *= maxW / tw;
    ctx.font = font(fontKey, size, weight);
    return size;
  }

  // ------------------------------------------------------------------ data caches
  const weather = new Map(); // key → { data, checked, pending }
  function getWeather(place, units) {
    place = String(place || '').trim();
    const key = `${place.toLowerCase()}|${units}`;
    let e = weather.get(key);
    if (!e) { e = { data: null, checked: 0, pending: false, born: Date.now() }; weather.set(key, e); }
    if (weather.size > 20) weather.delete(weather.keys().next().value);
    // wait until typing pauses; then ask every minute (the main process only calls the service every 15 minutes)
    if (place && Date.now() - e.born > 1200 && !e.pending && Date.now() - e.checked > 60000 && api && api.weather) {
      e.pending = true;
      api.weather(place, units).then((d) => { e.data = d; }).catch((err) => { e.data = { error: err.message }; })
        .finally(() => { e.pending = false; e.checked = Date.now(); });
    }
    return e.data;
  }
  const files = new Map(); // path → { data, checked, pending }
  function getFile(path) {
    if (!path) return null;
    let e = files.get(path);
    if (!e) { e = { data: null, checked: 0, pending: false }; files.set(path, e); }
    if (!e.pending && Date.now() - e.checked > 3000 && api && api.readTextFile) {
      e.pending = true;
      api.readTextFile(path).then((d) => { e.data = d; }).catch((err) => { e.data = { error: err.message }; })
        .finally(() => { e.pending = false; e.checked = Date.now(); });
    }
    return e.data;
  }
  const fileLines = (d) => (d && d.text ? d.text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : []);

  // ------------------------------------------------------------------ weather icons
  // WMO weather codes → a kind of icon and a description.
  function kindOf(code) {
    if (code == null) return 'cloud';
    if (code === 0) return 'clear';
    if (code <= 2) return 'partly';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 51 && code <= 67) return 'rain';
    if (code >= 71 && code <= 77) return 'snow';
    if (code >= 80 && code <= 82) return 'rain';
    if (code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'cloud';
  }
  const DESC = {
    0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Freezing fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail',
  };
  function cloud(ctx, x, y, s, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x - s * 0.28, y + s * 0.05, s * 0.22, 0, TAU);
    ctx.arc(x, y - s * 0.08, s * 0.3, 0, TAU);
    ctx.arc(x + s * 0.3, y + s * 0.04, s * 0.22, 0, TAU);
    ctx.fill();
    ctx.fillRect(x - s * 0.5, y + s * 0.04, s, s * 0.23);
    ctx.beginPath(); ctx.arc(x - s * 0.5, y + s * 0.155, s * 0.115, 0, TAU); ctx.arc(x + s * 0.5, y + s * 0.155, s * 0.115, 0, TAU); ctx.fill();
  }
  function sun(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.3);
    ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = s * 0.06; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36); ctx.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); ctx.stroke(); }
    ctx.restore();
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 0.28);
    g.addColorStop(0, '#fff6b0'); g.addColorStop(1, '#ffb703');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 0.27, 0, TAU); ctx.fill();
  }
  function moon(ctx, x, y, s) {
    ctx.fillStyle = '#f1f0d8'; ctx.beginPath(); ctx.arc(x, y, s * 0.28, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(x + s * 0.14, y - s * 0.08, s * 0.24, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  // Drawn into its own small canvas so the moon's cut-out doesn't punch through the background.
  const iconCanvas = document.createElement('canvas');
  function weatherIcon(ctx, code, cx, cy, size, isDay, t) {
    const s = Math.max(8, Math.round(size));
    if (iconCanvas.width !== s * 2) { iconCanvas.width = s * 2; iconCanvas.height = s * 2; }
    const g = iconCanvas.getContext('2d');
    g.clearRect(0, 0, s * 2, s * 2);
    const x = s, y = s;
    const k = kindOf(code);
    if (k === 'clear') { if (isDay) sun(g, x, y, s * 1.3, t); else moon(g, x, y, s * 1.3); }
    else if (k === 'partly') {
      if (isDay) sun(g, x + s * 0.22, y - s * 0.2, s * 0.95, t); else moon(g, x + s * 0.22, y - s * 0.2, s * 0.95);
      cloud(g, x - s * 0.08, y + s * 0.12, s, '#e8eef6');
    } else if (k === 'fog') {
      cloud(g, x, y - s * 0.1, s, '#c9d1db');
      g.strokeStyle = '#c9d1db'; g.lineWidth = s * 0.06; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const o = Math.sin(t * 0.8 + i) * s * 0.06; g.beginPath(); g.moveTo(x - s * 0.45 + o, y + s * 0.3 + i * s * 0.12); g.lineTo(x + s * 0.45 + o, y + s * 0.3 + i * s * 0.12); g.stroke(); }
    } else {
      const dark = k === 'storm' ? '#7d8796' : k === 'cloud' ? '#dfe5ee' : '#aab4c3';
      cloud(g, x, y - s * 0.12, s, dark);
      if (k === 'rain' || k === 'storm') {
        g.strokeStyle = '#5cc8ff'; g.lineWidth = s * 0.05; g.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const f = (t * 1.6 + i * 0.37) % 1;
          const dx = x - s * 0.36 + i * s * 0.18 - f * s * 0.06, dy = y + s * 0.2 + f * s * 0.42;
          g.globalAlpha = 1 - f; g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx - s * 0.04, dy + s * 0.12); g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (k === 'snow') {
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 6; i++) {
          const f = (t * 0.5 + i * 0.29) % 1;
          const dx = x - s * 0.38 + i * s * 0.15 + Math.sin(t * 2 + i) * s * 0.04, dy = y + s * 0.18 + f * s * 0.45;
          g.globalAlpha = 1 - f * 0.8; g.beginPath(); g.arc(dx, dy, s * 0.045, 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
      }
      if (k === 'storm' && (t % 3) < 0.25) {
        g.fillStyle = '#ffe14d'; g.beginPath();
        g.moveTo(x + s * 0.05, y + s * 0.08); g.lineTo(x - s * 0.12, y + s * 0.42); g.lineTo(x + s * 0.02, y + s * 0.4);
        g.lineTo(x - s * 0.06, y + s * 0.7); g.lineTo(x + s * 0.16, y + s * 0.3); g.lineTo(x + s * 0.02, y + s * 0.32); g.closePath(); g.fill();
      }
    }
    ctx.drawImage(iconCanvas, cx - s, cy - s);
  }

  // Background for the weather and board scenes.
  const BG_LIVE = { key: 'bg', label: 'Background', type: 'select', default: 'sky', options: [['sky', 'Sky (matches the weather)'], ['dark', 'Dark'], ['black', 'Black'], ['clear', 'See-through']] };
  function liveBackground(ctx, w, h, p, code, isDay) {
    if (p.bg === 'clear') return;
    if (p.bg === 'black') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
    if (p.bg === 'dark') { ctx.fillStyle = '#0b0f17'; ctx.fillRect(0, 0, w, h); return; }
    const k = kindOf(code);
    const [a, b] = !isDay ? ['#050a1e', '#17224a']
      : k === 'clear' || k === 'partly' ? ['#1f6fc2', '#79c1f2']
        : k === 'storm' ? ['#23272f', '#4b5361']
          : k === 'snow' ? ['#56677f', '#a9b8cc'] : ['#3d4b5e', '#7d8ca1'];
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (!isDay) { // a few stars
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 0; i < 40; i++) ctx.fillRect(hash(i) * w, hash(i + 99) * h * 0.6, 1.5, 1.5);
    }
  }
  function message(ctx, w, h, text, fg, fontKey) {
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, text, fontKey, w * 0.9, h * 0.09);
    ctx.fillText(text, w / 2, h / 2);
    ctx.textAlign = 'left';
  }
  const round = (v) => (v == null || Number.isNaN(v) ? '–' : Math.round(v));
  const dayName = (iso, i) => (i === 0 ? 'Today' : new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }));

  // ------------------------------------------------------------------ Weather
  def('live-weather', 'Weather', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const d = getWeather(p.place, p.units);
    const ok = d && !d.error && d.current;
    liveBackground(ctx, w, h, p, ok ? d.current.code : 2, ok ? d.current.isDay : true);
    if (!String(p.place || '').trim()) return message(ctx, w, h, 'Weather: type your city in the Inspector', p.color, p.font);
    if (!d) return message(ctx, w, h, 'Loading weather…', p.color, p.font);
    if (d.error) return message(ctx, w, h, d.error, p.color, p.font);
    const c = d.current;
    const fc = p.layout === 'forecast' && d.daily.length > 1;
    const topH = fc ? h * 0.6 : h;
    // current conditions: icon | temperature + description
    const iconS = Math.min(topH * 0.36, w * 0.2);
    weatherIcon(ctx, c.code, w * 0.27, topH * 0.5, iconS, c.isDay, t);
    ctx.fillStyle = p.color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const x = w * 0.47;
    fitFont(ctx, `${round(c.temp)}°${d.units}`, p.font, w * 0.48, topH * 0.38, 'bold');
    ctx.fillText(`${round(c.temp)}°${d.units}`, x, topH * 0.52);
    fitFont(ctx, DESC[c.code] || '', p.font, w * 0.5, topH * 0.11);
    ctx.fillText(DESC[c.code] || '', x, topH * 0.68);
    ctx.fillStyle = rgba(p.color, 0.75);
    const sub = `${d.place} · feels ${round(c.feels)}° · wind ${round(c.windSpeed)} ${d.wind}`;
    fitFont(ctx, sub, p.font, w * 0.5, topH * 0.07);
    ctx.fillText(sub, x, topH * 0.8);
    if (fc) { // next days
      const days = d.daily.slice(0, 5);
      const cw = w / days.length;
      ctx.fillStyle = rgba('#000000', p.bg === 'clear' ? 0 : 0.18); ctx.fillRect(0, topH, w, h - topH);
      days.forEach((day, i) => {
        const cx = cw * (i + 0.5), bh = h - topH;
        ctx.fillStyle = p.color; ctx.textAlign = 'center';
        fitFont(ctx, dayName(day.date, i), p.font, cw * 0.85, bh * 0.16, 'bold');
        ctx.fillText(dayName(day.date, i), cx, topH + bh * 0.22);
        weatherIcon(ctx, day.code, cx, topH + bh * 0.5, Math.min(bh * 0.22, cw * 0.3), true, t + i);
        const hl = `${round(day.max)}° / ${round(day.min)}°`;
        fitFont(ctx, hl, p.font, cw * 0.85, bh * 0.14);
        ctx.fillText(hl, cx, topH + bh * 0.88);
      });
      ctx.textAlign = 'left';
    }
    if (d.stale) { ctx.fillStyle = rgba(p.color, 0.5); ctx.font = font(p.font, h * 0.035); ctx.fillText('offline: showing last forecast', w * 0.02, h * 0.06); }
  }, true, {
    params: [
      { key: 'place', label: 'City (e.g. Denver, CO)', type: 'text', default: '' },
      { key: 'units', label: 'Units', type: 'select', default: 'f', options: [['f', '°F, mph'], ['c', '°C, km/h']] },
      { key: 'layout', label: 'Layout', type: 'select', default: 'forecast', options: [['forecast', 'Now + next days'], ['now', 'Right now only']] },
      BG_LIVE, color('color', 'Text color', '#ffffff'), fontParam('sans'),
    ],
  });

  // ------------------------------------------------------------------ Info board
  def('live-board', 'Info board (clock, weather, messages)', G, (ctx, w, h, t, info) => {
    const p = info.params;
    const wantWeather = String(p.place || '').trim();
    const d = wantWeather ? getWeather(p.place, p.units) : null;
    const ok = d && !d.error && d.current;
    liveBackground(ctx, w, h, p, ok ? d.current.code : 0, ok ? d.current.isDay : new Date().getHours() >= 7 && new Date().getHours() < 18);
    const now = new Date();
    const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: p.clock !== '24' });
    const date = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    // messages: from the text box, or from a file (one per line)
    let msgs = String(p.messages || '').split('|').map((s) => s.trim()).filter(Boolean);
    if (p.file) { const f = getFile(p.file); const fl = fileLines(f); if (fl.length) msgs = fl; }
    const pad = w * 0.05;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    // clock + date (left)
    ctx.fillStyle = p.color;
    fitFont(ctx, time, p.font, w * (ok ? 0.55 : 0.9), h * 0.34, 'bold');
    ctx.fillText(time, pad, h * 0.38);
    ctx.fillStyle = p.accent;
    fitFont(ctx, date, p.font, w * (ok ? 0.55 : 0.9), h * 0.09);
    ctx.fillText(date, pad, h * 0.52);
    // weather (right)
    if (ok) {
      const c = d.current;
      weatherIcon(ctx, c.code, w * 0.74, h * 0.25, Math.min(h * 0.16, w * 0.1), c.isDay, t);
      ctx.fillStyle = p.color; ctx.textAlign = 'left';
      fitFont(ctx, `${round(c.temp)}°`, p.font, w * 0.13, h * 0.2, 'bold');
      ctx.fillText(`${round(c.temp)}°`, w * 0.82, h * 0.32);
      ctx.fillStyle = p.accent;
      const today = d.daily[0];
      const line = `${DESC[c.code] || ''}${today ? ` · ${round(today.max)}° / ${round(today.min)}°` : ''}`;
      fitFont(ctx, line, p.font, w * 0.3, h * 0.06);
      ctx.fillText(line, w * 0.66, h * 0.5);
    } else if (wantWeather && d && d.error) {
      ctx.fillStyle = rgba(p.color, 0.6); fitFont(ctx, d.error, p.font, w * 0.3, h * 0.05); ctx.fillText(d.error, w * 0.66, h * 0.3);
    }
    // divider + rotating message (bottom)
    ctx.fillStyle = rgba(p.accent, 0.6); ctx.fillRect(pad, h * 0.62, w - pad * 2, Math.max(1, h * 0.006));
    if (msgs.length) {
      const secs = Math.max(2, +p.seconds || 6);
      const i = Math.floor(t / secs) % msgs.length;
      const ph = (t % secs) / secs;
      ctx.globalAlpha = clamp01(Math.min(ph * 8, (1 - ph) * 8));
      ctx.fillStyle = p.color; ctx.textAlign = 'center';
      fitFont(ctx, msgs[i], p.font, w - pad * 2, h * 0.17);
      ctx.fillText(msgs[i], w / 2, h * 0.86);
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
  }, true, {
    params: [
      { key: 'messages', label: 'Messages (| between them)', type: 'text', default: 'Welcome!|Happy holidays|Drinks are in the kitchen' },
      { key: 'file', label: 'Or messages from a file', type: 'file', default: '' },
      { key: 'seconds', label: 'Seconds per message', type: 'number', min: 2, max: 30, step: 1, default: 6 },
      { key: 'place', label: 'Weather city (blank = none)', type: 'text', default: '' },
      { key: 'units', label: 'Units', type: 'select', default: 'f', options: [['f', '°F'], ['c', '°C']] },
      { key: 'clock', label: 'Clock', type: 'select', default: '12', options: [['12', '12-hour'], ['24', '24-hour']] },
      { ...BG_LIVE, default: 'dark' }, color('color', 'Text color', '#ffffff'), color('accent', 'Accent color', '#7cc7ff'), fontParam('sans'),
    ],
  });

  // ------------------------------------------------------------------ Text from a file
  def('live-file', 'Text from a file', G, (ctx, w, h, t, info) => {
    const p = info.params;
    if (p.bg !== 'clear') { ctx.fillStyle = p.bgColor; ctx.fillRect(0, 0, w, h); }
    if (!p.file) return message(ctx, w, h, 'Choose a text file in the Inspector', p.color, p.font);
    const f = getFile(p.file);
    if (!f) return message(ctx, w, h, 'Reading…', p.color, p.font);
    if (f.error) return message(ctx, w, h, f.error, p.color, p.font);
    const ls = fileLines(f);
    if (!ls.length) return message(ctx, w, h, `${f.name} is empty`, p.color, p.font);
    if (p.style === 'neon') { ctx.shadowColor = p.color; ctx.shadowBlur = h * 0.04; }
    ctx.fillStyle = p.color; ctx.textBaseline = 'middle';
    if (p.mode === 'scroll') { // one long ticker
      const text = ls.join('   •   ') + '   •   ';
      ctx.font = font(p.font, h * 0.55, 'bold');
      const tw = Math.max(1, ctx.measureText(text).width);
      let x = -((t * (+p.speed || 5) * h * 0.25) % tw);
      for (; x < w; x += tw) ctx.fillText(text, x, h * 0.52);
    } else if (p.mode === 'all') { // every line, sized to fit
      const n = Math.min(ls.length, 12);
      const lh = h * 0.9 / n;
      ctx.textAlign = 'center';
      let size = lh * 0.8;
      ctx.font = font(p.font, size, 'bold');
      const widest = Math.max(1, ...ls.slice(0, n).map((l) => ctx.measureText(l).width));
      if (widest > w * 0.92) size *= w * 0.92 / widest;
      ctx.font = font(p.font, size, 'bold');
      ls.slice(0, n).forEach((l, i) => ctx.fillText(l, w / 2, h * 0.05 + lh * (i + 0.5)));
    } else { // one line at a time, fading
      const secs = Math.max(1, +p.seconds || 5);
      const i = Math.floor(t / secs) % ls.length;
      const ph = (t % secs) / secs;
      ctx.globalAlpha = clamp01(Math.min(ph * 8, (1 - ph) * 8));
      ctx.textAlign = 'center';
      fitFont(ctx, ls[i], p.font, w * 0.92, h * 0.5, 'bold');
      ctx.fillText(ls[i], w / 2, h / 2);
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.textAlign = 'left';
  }, true, {
    params: [
      { key: 'file', label: 'Text file (one message per line)', type: 'file', default: '' },
      { key: 'mode', label: 'Show', type: 'select', default: 'rotate', options: [['rotate', 'One line at a time'], ['scroll', 'Scrolling ticker'], ['all', 'All lines at once']] },
      { key: 'seconds', label: 'Seconds per line', type: 'number', min: 1, max: 30, step: 1, default: 5 },
      { key: 'speed', label: 'Scroll speed', type: 'number', min: 1, max: 20, step: 1, default: 5 },
      { key: 'style', label: 'Style', type: 'select', default: 'plain', options: [['plain', 'Plain'], ['neon', 'Neon glow']] },
      color('color', 'Text color', '#ffffff'),
      { key: 'bg', label: 'Background', type: 'select', default: 'solid', options: [['solid', 'Solid colour'], ['clear', 'See-through']] },
      color('bgColor', 'Background color', '#000000'), fontParam('sans'),
    ],
  });
}());

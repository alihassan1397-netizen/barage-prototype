/* Pitlean 3D ride story (Ali, Dec 17-19): the ride replayed on a dark 3D map, 15 s, Instagram safe zones.
   Broadcast look (option C): ride clock + lean trace while the ride flows, then at the ride's max lean the replay
   glides into slow motion, the camera zooms into the turn and orbits, the dot glides up above a fixed lean block
   (angle, gauge, Ali's per-degree rider), REPLAY / SLOW-MO tags. Then one continuous turn into the whole route +
   stats card. Nothing abrupt: every speed and overlay change eases in video time. No speed figures anywhere
   (Ali's rule: nothing rewards speed).
   Frames are rendered one by one (each waits for its map tiles) and encoded with WebCodecs into an MP4
   (pl/vendor/mp4-muxer.js), so the video is smooth on any phone. PLStory falls back to the 2D story when
   WebGL, VideoEncoder or the map is not available. Prototype + previews: project files previews/story3d/. */
(function () {
  'use strict';
  const W = 1080, H = 1920, CW = 540, CH = 960, FPS = 30, V_TARGET = 15;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), ease = t => { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const ph = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const aLerp = (a, b, k) => a + (((b - a) % 360 + 540) % 360 - 180) * k;
  const SANS = 'Inter, system-ui, sans-serif', COND = '"Barlow Condensed", Inter, sans-serif', M_LAT = 111320, DT = .25, ML = 96;
  const durS = s => { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`; };
  const clock = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`; };

  /* ---------- shared assets ---------- */
  let RIDER = null, GR = null;
  function loadRider() {
    if (RIDER) return Promise.resolve(RIDER);
    const L = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
    return Promise.all(Array.from({ length: 61 }, (_, k) => L('lean3/f' + String(k).padStart(2, '0') + '.webp'))).then(a => (RIDER = a));
  }
  function grain() {
    if (GR) return GR; const c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d'), n = x.createImageData(CW, CH), a = n.data; let s = 7;
    for (let i = 0; i < a.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = s >> 16 & 255; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 14; }
    x.putImageData(n, 0, 0); return (GR = c);
  }
  let muxP = null;
  function loadMux() {
    if (window.Mp4Muxer) return Promise.resolve(window.Mp4Muxer);
    return muxP || (muxP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'pl/vendor/mp4-muxer.js?v=1'; s.onload = () => window.Mp4Muxer ? ok(window.Mp4Muxer) : no(new Error('mux')); s.onerror = () => { muxP = null; no(new Error('mux load')); }; document.head.append(s); }));
  }
  function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { return false; } }
  async function pickCodec() {
    if (!window.VideoEncoder || !window.VideoFrame) return null;
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
      const cfg = { codec, width: W, height: H, bitrate: 9e6, framerate: FPS, avc: { format: 'avc' } };
      try { const r = await VideoEncoder.isConfigSupported(cfg); if (r && r.supported) return cfg; } catch (_) {}
    }
    return null;
  }
  /* can this device make the 3D story? (WebGL + H.264 WebCodecs + the map library) */
  async function can() { return webgl() && !!(await pickCodec()) && typeof window.m3Lib === 'function'; }

  /* ---------- one story ---------- */
  function Story(r, info, acc) {
    const ACC = acc.join(','), ACCS = `rgb(${ACC})`;
    const SUM = { title: info.title, sub: info.sub, km: info.km, secs: info.secs, leanL: info.leanL, leanR: info.leanR, g: info.g };
    /* dense resample every 0.25 s of ride time */
    const RAW = (r.track || []).filter(p => p && isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]));
    const t0 = RAW[0][2], LAT0 = RAW[0][0], LNG0 = RAW[0][1], KX = Math.cos(LAT0 * Math.PI / 180) * M_LAT;
    const P = []; RAW.forEach(p => { const t = p[2] - t0; if (P.length && t <= P[P.length - 1].t) return; P.push({ x: (p[1] - LNG0) * KX, y: (p[0] - LAT0) * M_LAT, t, l: +p[4] || 0 }); });
    const S_END = P[P.length - 1].t, D = [];
    let j = 0;
    for (let s = 0; s <= S_END + 1e-6; s += DT) {
      while (j < P.length - 2 && P[j + 1].t < s) j++;
      const a = P[Math.max(0, j - 1)], b = P[j], c = P[Math.min(P.length - 1, j + 1)], d = P[Math.min(P.length - 1, j + 2)];
      const u = clamp((s - b.t) / Math.max(1e-6, c.t - b.t), 0, 1);
      const cr = (p0, p1, p2, p3) => .5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
      D.push({ s, x: cr(a.x, b.x, c.x, d.x), y: cr(a.y, b.y, c.y, d.y), l: lerp(b.l, c.l, u) });
    }
    if (D.length < 2) D.push(Object.assign({}, D[0], { s: DT }));
    D[0].d = 0; for (let i = 1; i < D.length; i++) D[i].d = D[i - 1].d + Math.hypot(D[i].x - D[i - 1].x, D[i].y - D[i - 1].y);
    { const L = D.map(q => q.l); for (let i = 0; i < D.length; i++) { let a = 0, n = 0; for (let k = -4; k <= 4; k++) { const q = L[i + k]; if (q != null) { a += q; n++; } } D[i].ls = a / n; } }
    { /* heading: 45 m behind/ahead along the path, smoothed, unwrapped */
      let lo = 0, hi = 0; const Hd = [];
      for (let i = 0; i < D.length; i++) { while (D[lo].d < D[i].d - 45 && lo < i) lo++; while (hi < D.length - 1 && D[hi].d < D[i].d + 45) hi++; const dx = D[hi].x - D[lo].x, dy = D[hi].y - D[lo].y; Hd.push(Math.hypot(dx, dy) > 3 ? [dx, dy] : null); }
      for (let i = 0; i < D.length; i++) if (!Hd[i]) Hd[i] = Hd[i - 1] || null;
      for (let i = D.length - 1; i >= 0; i--) if (!Hd[i]) Hd[i] = Hd[i + 1] || [0, 1];
      const Wn = 24; for (let i = 0; i < D.length; i++) { let sx = 0, sy = 0; for (let k = -Wn; k <= Wn; k++) { const h = Hd[clamp(i + k, 0, D.length - 1)], n = Math.hypot(h[0], h[1]) || 1, w = 1 - Math.abs(k) / (Wn + 1); sx += h[0] / n * w; sy += h[1] / n * w; } D[i].hd = Math.atan2(sx, sy) * 180 / Math.PI; }
      for (let i = 1; i < D.length; i++) { while (D[i].hd - D[i - 1].hd > 180) D[i].hd -= 360; while (D[i].hd - D[i - 1].hd < -180) D[i].hd += 360; }
    }
    const at = s => { s = clamp(s, 0, S_END); const f = s / DT, i = Math.min(D.length - 2, Math.floor(f)), u = clamp(f - i, 0, 1), a = D[i], b = D[i + 1]; const q = {}; for (const k of ['x', 'y', 'ls', 'hd', 'd']) q[k] = lerp(a[k], b[k], u); q.lng = LNG0 + q.x / KX; q.lat = LAT0 + q.y / M_LAT; return q; };
    const LL = q => [LNG0 + q.x / KX, LAT0 + q.y / M_LAT];

    /* max lean = biggest smoothed |lean| */
    let bi = 0; for (let i = 0; i < D.length; i++) if (Math.abs(D[i].ls) > Math.abs(D[bi].ls)) bi = i;
    const EV = { peak: D[bi].s, side: D[bi].ls < 0 ? 'L' : 'R', raw: Math.abs(D[bi].ls) };
    const hasLean = EV.raw >= 5;
    /* the gauge shows the ride's recorded max for that side at the peak (the track is sampled/smoothed) */
    const maxL = Math.max(1, ...D.map(q => -q.ls)), maxR = Math.max(1, ...D.map(q => q.ls));
    const leanShow = l => l < 0 ? l * (SUM.leanL ? SUM.leanL / maxL : 1) : l * (SUM.leanR ? SUM.leanR / maxR : 1);

    /* time warp in VIDEO time: eases off the start, glides into slow motion before the max lean, holds,
       eases back up into the ending. The run-up speed is solved so the whole story is ~15 s. */
    const V_INTRO = 1.4, V_OUTRO = 2.9, RS = .9, RP = 14, START = 1.0, TR = 1.5, H1 = 1.5, H2 = 1.6, TRP = 1.2;
    let RB = 125, UC = 0, VT = [], V_RIDE = 0, V_END = 0;
    const rateU = (u, uc) => { const st = .03 + .97 * ease(ph(u, 0, START)); if (!hasLean) return RB * st; const dn = ease(ph(u, uc - H1 - TR, uc - H1)), up = ease(ph(u, uc + H2, uc + H2 + TRP)); let lr = lerp(Math.log(RB), Math.log(RS), dn); lr = lerp(lr, Math.log(RP), up); return Math.exp(lr) * st; };
    const rideOf = (uEnd, uc) => { let s = 0; for (let u = 0; u < uEnd; u += .01) s += rateU(u + .005, uc) * .01; return s; };
    function warp1() {
      if (hasLean) { let lo = 0, hi = 80; for (let k = 0; k < 34; k++) { const m = (lo + hi) / 2; rideOf(m, m) < EV.peak ? lo = m : hi = m; } UC = (lo + hi) / 2; }
      let s = 0, u = 0; VT = [[0, 0]]; while (s < S_END && u < 120) { s += rateU(u + .005, UC) * .01; u += .01; VT.push([Math.min(s, S_END), u]); }
      V_RIDE = u; V_END = V_INTRO + V_RIDE + V_OUTRO;
    }
    { let a = 2, b = 4000; for (let k = 0; k < 22; k++) { RB = (a + b) / 2; warp1(); V_END > V_TARGET ? a = RB : b = RB; } RB = (a + b) / 2; warp1(); }
    const rideAt = v => { const u = v - V_INTRO; if (u <= 0) return 0; if (u >= V_RIDE) return S_END; let lo = 0, hi = VT.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; VT[m][1] < u ? lo = m : hi = m; } const a = VT[lo], b = VT[hi]; return lerp(a[0], b[0], (u - a[1]) / Math.max(1e-9, b[1] - a[1])); };
    const fade = u => 1 - ease(ph(u, V_RIDE - .4, V_RIDE + 1.3));
    const LW = v => { if (!hasLean) return 0; const u = v - V_INTRO; return ease(ph(u, UC - H1 - TR - .3, UC - H1 + .2)) * fade(u); };
    const LWin = v => { if (!hasLean) return 0; const u = v - V_INTRO; return ease(ph(u, UC - H1 - TR - .3, UC - H1 + .2)); };
    const PK = v => { if (!hasLean) return 0; const u = v - V_INTRO; return ease(ph(u, UC - 1.1, UC - .1)) * fade(u); };
    const ORB = v => { const u = v - V_INTRO; return hasLean ? ease(ph(u, UC - H1 - TR, V_RIDE + 1.8)) : ease(ph(u, V_RIDE - .3, V_RIDE + 1.8)); };

    /* overview of the whole route for the ending */
    const xs = D.map(q => q.x), ys = D.map(q => q.y);
    const OV = (() => { const c = { lng: LNG0 + (Math.min(...xs) + Math.max(...xs)) / 2 / KX, lat: LAT0 + (Math.min(...ys) + Math.max(...ys)) / 2 / M_LAT };
      const span = Math.max(80, Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * .62);
      return { c, z: Math.min(16.5, Math.log2(156543 * Math.cos(LAT0 * Math.PI / 180) * 430 / span)) }; })();
    /* ending bearing: lay the route across the screen (its main direction + 90) */
    const END_BRG = (() => { const a = D[0], b = D[D.length - 1]; let dx = b.x - a.x, dy = b.y - a.y; if (Math.hypot(dx, dy) < 200) { let fi = 0; D.forEach((q, i) => { if (Math.hypot(q.x - a.x, q.y - a.y) > Math.hypot(D[fi].x - a.x, D[fi].y - a.y)) fi = i; }); dx = D[fi].x - a.x; dy = D[fi].y - a.y; } return Math.atan2(dx, dy) * 180 / Math.PI + 90; })();
    const hE = at(rideAt(V_INTRO + UC - H1 - TR)).hd;
    const TOT = hasLean ? 150 + (((END_BRG - (hE + 150)) % 360) + 360) % 360 : 0;

    function camera(v, s, q) {
      const lW = LW(v), iN = out(ph(v, 0, V_INTRO + .4)), oN = ease(ph(v, V_INTRO + V_RIDE - .3, V_INTRO + V_RIDE + 1.8));
      /* soft follow: the camera aims where the dot was over the last ~1.5 s, capped at 85 px behind */
      let sx = 0, sy = 0, sh = 0, sw = 0; for (let k = 0; k <= 36; k++) { const w = Math.exp(-k * .05 / .35), qq = at(rideAt(v - k * .05)); sx += qq.x * w; sy += qq.y * w; sh += qq.hd * w; sw += w; }
      sx /= sw; sy /= sw; sh /= sw;
      { const mpp = 156543 * Math.cos(LAT0 * Math.PI / 180) / Math.pow(2, 13.1), mx = 85 * mpp, dx = sx - q.x, dy = sy - q.y, dd = Math.hypot(dx, dy); if (dd > mx) { sx = q.x + dx / dd * mx; sy = q.y + dy / dd * mx; } }
      const tr = 1 - lW, cx = lerp(q.x, sx, tr), cy = lerp(q.y, sy, tr);
      let brg = hasLean ? aLerp(sh, hE, LWin(v)) + ORB(v) * TOT : aLerp(sh, END_BRG, ORB(v));
      const cam = { lng: LNG0 + cx / KX, lat: LAT0 + cy / M_LAT, zoom: 13.1, pitch: 52, bearing: brg, pad: 70 };
      cam.zoom = lerp(cam.zoom, 17.5, lW); cam.pitch = lerp(cam.pitch, 60, lW); cam.pad = lerp(cam.pad, -400, lW); /* dot glides up above the lean block */
      if (iN < 1) { cam.zoom = lerp(11.6, cam.zoom, iN); cam.pitch = lerp(10, cam.pitch, iN); cam.bearing = lerp(cam.bearing - 40, cam.bearing, iN); }
      if (oN > 0) { cam.lng = lerp(cam.lng, OV.c.lng, oN); cam.lat = lerp(cam.lat, OV.c.lat, oN); cam.zoom = lerp(cam.zoom, OV.z - 2.05, oN); cam.pitch = lerp(cam.pitch, 40, oN); cam.pad = lerp(cam.pad, -190, oN); }
      return cam;
    }

    /* ---------- drawing ---------- */
    function txt(x, s, X, Y, font, col, al, a, ls) { if (a <= 0) return; x.save(); x.globalAlpha = a == null ? 1 : a; x.font = font; x.fillStyle = col; x.textAlign = al || 'left'; if (ls != null && 'letterSpacing' in x) x.letterSpacing = ls + 'px'; x.fillText(s, X, Y); x.restore(); }
    function rr(x, X, Y, w, h, rad) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, rad); else x.rect(X, Y, w, h); }
    function fit(x, s, font, max) { x.font = font; if (x.measureText(s).width <= max) return s; while (s.length > 3 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
    function dot(x, X, Y, sc, t) { const p = 1 + .2 * Math.sin(t * 6); x.save(); x.shadowColor = ACCS; x.shadowBlur = 50 * sc; x.fillStyle = ACCS; x.beginPath(); x.arc(X, Y, 17 * sc * p, 0, 7); x.fill(); x.shadowBlur = 0; x.fillStyle = '#fff'; x.beginPath(); x.arc(X, Y, 8 * sc, 0, 7); x.fill(); x.restore(); }
    function rider(x, cx, cy, h, lean, a) {
      const im = RIDER && RIDER[clamp(Math.round(Math.abs(lean)), 0, 60)]; if (!im || a <= 0) return; const sc = h / 410;
      x.save(); x.globalAlpha = a; x.translate(cx, cy); if (lean > 0) x.scale(-1, 1);
      const g = x.createRadialGradient(0, 0, 4, 0, 0, 190 * sc); g.addColorStop(0, `rgba(${ACC},.55)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.save(); x.scale(1, .22); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 190 * sc, 0, 7); x.fill(); x.restore();
      x.drawImage(im, -238 * sc, -424 * sc, 449 * sc, 427 * sc); x.restore();
    }
    function gaugeArc(x, cx, cy, R, lean, a, w) {
      if (a <= 0) return; x.save(); x.globalAlpha = a; x.lineCap = 'round';
      x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, R, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
      for (let d = -60; d <= 60; d += 10) { const an = Math.PI * 1.5 + d / 60 * Math.PI * .45, L = d % 30 ? 10 : 22; x.strokeStyle = d === 0 ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.28)'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx + Math.cos(an) * (R + w * .9), cy + Math.sin(an) * (R + w * .9)); x.lineTo(cx + Math.cos(an) * (R + w * .9 + L), cy + Math.sin(an) * (R + w * .9 + L)); x.stroke(); }
      const mid = Math.PI * 1.5, an = mid + clamp(lean / 60, -1, 1) * Math.PI * .45;
      x.shadowColor = ACCS; x.shadowBlur = 26; x.strokeStyle = ACCS; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, R, Math.min(mid, an), Math.max(mid, an)); x.stroke(); x.shadowBlur = 0;
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + Math.cos(an) * R, cy + Math.sin(an) * R, w * .75, 0, 7); x.fill(); x.restore();
    }
    function pill(x, s, X, Y, a, col, al) {
      if (a <= 0) return; x.save(); x.globalAlpha = a; x.font = `800 26px ${SANS}`; if ('letterSpacing' in x) x.letterSpacing = '4px'; const w = x.measureText(s).width + 56, L = al === 'center' ? X - w / 2 : al === 'right' ? X - w : X;
      rr(x, L, Y, w, 56, 28); x.fillStyle = 'rgba(10,10,12,.78)'; x.fill(); x.strokeStyle = col || 'rgba(255,255,255,.18)'; x.lineWidth = 2; x.stroke(); x.fillStyle = col || '#fff'; x.textAlign = 'left'; x.fillText(s, L + 30, Y + 38); x.restore();
    }
    function header(x, a, logo) {
      if (a <= 0) return; const hy = (1 - a) * -30 + 170;
      x.save(); x.globalAlpha = a; const g = x.createLinearGradient(0, 0, 0, 590); g.addColorStop(0, 'rgba(8,8,10,.92)'); g.addColorStop(.6, 'rgba(8,8,10,.55)'); g.addColorStop(1, 'rgba(8,8,10,0)'); x.fillStyle = g; x.fillRect(0, 0, W, 590); x.restore();
      if (logo) { x.save(); x.globalAlpha = a; rr(x, ML, 86 + hy, 80, 80, 22); x.clip(); x.drawImage(logo, ML, 86 + hy, 80, 80); x.restore(); }
      txt(x, 'Pitlean', ML + 100, 140 + hy, `800 42px ${SANS}`, '#fff', 'left', a, -1); txt(x, 'RIDE STORY', W - ML, 136 + hy, `700 24px ${SANS}`, ACCS, 'right', a, 4);
      txt(x, fit(x, SUM.title, `800 70px ${SANS}`, W - 2 * ML), ML, 262 + hy, `800 70px ${SANS}`, '#fff', 'left', a, -2); txt(x, SUM.sub, ML, 316 + hy, `500 32px ${SANS}`, '#a2a2aa', 'left', a);
    }
    function stats(x, k) {
      if (k <= 0) return; const SY = -300, y = (1 - out(k)) * 120 + SY;
      x.save(); x.globalAlpha = out(k); const g = x.createLinearGradient(0, 1080 + SY, 0, H); g.addColorStop(0, 'rgba(8,8,10,0)'); g.addColorStop(.35, 'rgba(8,8,10,.86)'); g.addColorStop(1, 'rgba(8,8,10,.97)'); x.fillStyle = g; x.fillRect(0, 1080 + SY, W, 840 - SY); x.restore();
      const km = SUM.km * out(ph(k, .15, .75));
      txt(x, 'DISTANCE', ML, 1340 + y, `700 28px ${SANS}`, '#8d8d95', 'left', out(k), 4);
      const big = `italic 800 220px ${COND}`; x.font = big; const bw = x.measureText(km.toFixed(1)).width;
      txt(x, km.toFixed(1), ML - 8, 1540 + y, big, '#fff', 'left', out(k), -4); txt(x, 'km', ML - 8 + bw + 16, 1540 + y, `italic 800 80px ${COND}`, ACCS, 'left', out(k));
      [['RIDE TIME', durS(SUM.secs)], ['MAX LEAN L · R', `${SUM.leanL}° · ${SUM.leanR}°`], ['PEAK G', SUM.g ? SUM.g.toFixed(2) + ' G' : '–']].forEach((c, i) => {
        const a = out(ph(k, .3 + i * .1, .8 + i * .1)), cx = ML + i * 300, yy = (1 - a) * 36 + y;
        x.save(); x.globalAlpha = a; x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(cx, 1600 + yy, 2, 108); x.restore();
        txt(x, c[0], cx + 24, 1636 + yy, `700 23px ${SANS}`, '#8d8d95', 'left', a, 3); txt(x, c[1], cx + 24, 1700 + yy, `italic 800 64px ${COND}`, '#fff', 'left', a);
      });
      txt(x, 'pitlean.com', W - ML, 1488, `700 26px ${SANS}`, '#fff', 'right', out(ph(k, .7, 1)), 1);
    }
    function trace(x, X, Y, w, h, s, a, zk) {
      if (a <= 0) return; x.save(); x.globalAlpha = a;
      let s0 = 0, s1 = S_END; if (zk > 0 && hasLean) { s0 = lerp(0, Math.max(0, EV.peak - 14), ease(zk)); s1 = lerp(S_END, Math.min(S_END, EV.peak + 14), ease(zk)); }
      if (s1 - s0 < 1) s1 = s0 + 1;
      x.beginPath(); x.rect(X, Y - h, w, h * 2); x.clip();
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.setLineDash([6, 8]); x.lineWidth = 2; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w, Y); x.stroke(); x.setLineDash([]);
      const px = ss => X + (ss - s0) / (s1 - s0) * w, py = l => Y - leanShow(l) / 45 * h, step = Math.max(DT, (s1 - s0) / 500);
      x.lineJoin = 'round'; x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.25)'; x.beginPath(); for (let ss = s0; ss <= s1; ss += step) { const q = at(ss); ss === s0 ? x.moveTo(px(ss), py(q.ls)) : x.lineTo(px(ss), py(q.ls)); } x.stroke();
      x.strokeStyle = ACCS; x.lineWidth = 4; x.shadowColor = ACCS; x.shadowBlur = 10; x.beginPath(); for (let ss = s0; ss <= Math.min(s, s1); ss += step) { const q = at(ss); ss === s0 ? x.moveTo(px(ss), py(q.ls)) : x.lineTo(px(ss), py(q.ls)); } x.stroke(); x.shadowBlur = 0;
      if (s >= s0 && s <= s1) { const q = at(s); x.fillStyle = '#fff'; x.beginPath(); x.arc(px(s), py(q.ls), 7, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px(s), Y - h); x.lineTo(px(s), Y + h); x.stroke(); }
      x.restore();
    }
    function draw(x, v, s, q, map, logo) {
      const lW = LW(v), pk = PK(v), endK = ph(v, V_INTRO + V_RIDE + .2, V_END - .5), lean = leanShow(q.ls), u = v - V_INTRO;
      x.save(); x.fillStyle = '#08080a'; x.fillRect(0, 0, W, H); x.drawImage(map.getCanvas(), 0, 0, W, H);
      /* slow-mo grade: desaturate + dim (composite ops instead of ctx.filter, which older Safari lacks) */
      if (lW > 0) { x.globalCompositeOperation = 'saturation'; x.globalAlpha = .6 * lW; x.fillStyle = '#808080'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; x.globalAlpha = .25 * lW; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
      x.restore();
      const p = map.project([q.lng, q.lat]); dot(x, p.x * 2, p.y * 2, 1 + .5 * lW, v);
      { const g = x.createRadialGradient(540, 960, 300, 540, 960, 1200); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${.55 + .3 * lW})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      if (lW > 0) { x.save(); x.globalAlpha = .16 * lW; x.fillStyle = ACCS; x.globalCompositeOperation = 'overlay'; x.fillRect(0, 0, W, H); x.restore();
        x.save(); x.globalAlpha = lW; x.strokeStyle = `rgba(${ACC},.9)`; x.lineWidth = 6; rr(x, 56, 226, 968, 1300, 34); x.stroke(); x.restore(); }
      header(x, out(ph(v, .1, .9)) * (1 - lW), logo);
      if (lW > 0) { /* max lean block: fixed spot, the dot sits above it */
        const bx = 540, rh = 360, ry = 1350;
        pill(x, 'SLOW-MO', ML, 262, lW, ACCS, 'left'); pill(x, 'REPLAY', W - ML, 262, lW, '#fff', 'right');
        const gy = ry - rh * .42; gaugeArc(x, bx, gy, rh * .82, lean, lW, 14); rider(x, bx, ry, rh, lean, lW);
        const PV = Math.abs(leanShow(at(EV.peak).ls)), ang = Math.round(u >= UC ? Math.max(PV, Math.abs(lean)) : Math.abs(lean)), ty = gy - rh * .82 - 60;
        x.save(); x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 30; txt(x, ang + '°', bx, ty, `italic 800 150px ${COND}`, '#fff', 'center', lW); x.restore();
        txt(x, lean < 0 ? 'LEANING LEFT' : 'LEANING RIGHT', bx, ty + 52, `800 26px ${SANS}`, '#d7d7dc', 'center', lW, 6);
        txt(x, 'MAX LEAN', bx, ty - 140, `800 34px ${SANS}`, ACCS, 'center', pk, 10);
      }
      { /* telemetry: lean trace + ride clock + small live gauge */
        const a = out(ph(v, .6, 1.6)) * (1 - endK);
        if (a > 0) {
          x.save(); x.globalAlpha = a; const g = x.createLinearGradient(0, 1250, 0, H); g.addColorStop(0, 'rgba(8,8,10,0)'); g.addColorStop(.3, 'rgba(8,8,10,.6)'); g.addColorStop(1, 'rgba(8,8,10,.8)'); x.fillStyle = g; x.fillRect(0, 1250, W, 670); x.restore();
          trace(x, ML, 1410, W - 2 * ML, 52, s, a, lW);
          txt(x, 'LEAN THROUGH THE RIDE', ML, 1496, `700 22px ${SANS}`, '#8d8d95', 'left', a * (1 - lW), 3); txt(x, 'LEAN · AROUND THE PEAK', ML, 1496, `700 22px ${SANS}`, '#8d8d95', 'left', a * lW, 3);
          const ga = a * (1 - lW);
          if (ga > 0) { x.save(); x.globalAlpha = ga; x.fillStyle = 'rgba(8,8,10,.75)'; x.beginPath(); x.arc(892, 640, 88, 0, 7); x.fill(); x.restore(); gaugeArc(x, 892, 660, 58, lean, ga, 10); txt(x, Math.round(Math.abs(lean)) + '°', 892, 708, `italic 800 46px ${COND}`, '#fff', 'center', ga); }
          pill(x, clock(s), ML, 560, ga, '#fff', 'left');
        }
      }
      stats(x, endK);
      x.drawImage(grain(), 0, 0, W, H);
    }

    /* ---------- map ---------- */
    function style() {
      const rw = (a, b, z0) => ['interpolate', ['exponential', 1.6], ['zoom'], z0 || 5, a, 18, b], LN = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        cls = (...c) => ['all', LN, ['match', ['get', 'class'], c, true, false]], rd = { 'line-cap': 'round', 'line-join': 'round' };
      const bc = ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#1d1d21', 60, '#222227', 200, '#28282d', 500, '#2f2f35'];
      const E = { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } };
      return { version: 8,
        sky: { 'sky-color': '#0b0b0e', 'horizon-color': '#2a1418', 'fog-color': '#0d0d10', 'sky-horizon-blend': .6, 'horizon-fog-blend': .7, 'fog-ground-blend': .35, 'atmosphere-blend': 0 },
        sources: { ofm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', maxzoom: 14 }, full: { type: 'geojson', data: E }, done: { type: 'geojson', data: E, lineMetrics: true } },
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#141416' } },
          { id: 'sand', type: 'fill', source: 'ofm', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': '#17171a', 'fill-antialias': false } },
          { id: 'park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: { 'fill-color': '#16191a', 'fill-antialias': false } },
          { id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: { 'fill-color': '#07080a', 'fill-antialias': false } },
          { id: 'minor', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: cls('minor', 'service'), minzoom: 12.5, paint: { 'line-color': '#2a2a2f', 'line-width': rw(.4, 10, 12) }, layout: rd },
          { id: 'r3', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: cls('tertiary', 'secondary'), minzoom: 9, paint: { 'line-color': '#34343a', 'line-width': rw(.6, 16, 9) }, layout: rd },
          { id: 'r1', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: cls('primary'), minzoom: 6, paint: { 'line-color': '#3d3d44', 'line-width': rw(.6, 24, 6) }, layout: rd },
          { id: 'r0', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: cls('motorway', 'trunk'), minzoom: 4, paint: { 'line-color': '#4a4a52', 'line-width': rw(.5, 32, 5) }, layout: rd },
          { id: 'full', type: 'line', source: 'full', paint: { 'line-color': '#ffffff', 'line-opacity': .14, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 17, 7] }, layout: rd },
          { id: 'doneG', type: 'line', source: 'done', paint: { 'line-color': ACCS, 'line-opacity': .45, 'line-blur': ['interpolate', ['linear'], ['zoom'], 10, 5, 17, 16], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 10, 17, 34] }, layout: rd },
          { id: 'done', type: 'line', source: 'done', paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 17, 10], 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, `rgba(${ACC},.55)`, .85, ACCS, 1, '#ffffff'] }, layout: rd },
          { id: 'obld', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': bc,
            'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, ['coalesce', ['get', 'render_height'], 6]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .92, 'fill-extrusion-vertical-gradient': true } }] };
    }
    let map = null, host = null;
    function mapUp(ml) {
      return new Promise((ok, no) => {
        host = document.createElement('div'); host.setAttribute('aria-hidden', 'true');
        host.style.cssText = `position:fixed;left:-${CW + 400}px;top:0;width:${CW}px;height:${CH}px;pointer-events:none;overflow:hidden`;
        document.body.append(host);
        const to = setTimeout(() => no(new Error('map timeout')), 20000);
        try {
          map = new ml.Map({ container: host, style: style(), center: [LNG0, LAT0], zoom: 12, pitch: 50, maxPitch: 85, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 2,
            canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true }, preserveDrawingBuffer: true, maxTileCacheSize: 400 });
        } catch (e) { clearTimeout(to); return no(e); }
        map.on('error', e => console.warn('story map', e && e.error));
        map.on('load', () => { clearTimeout(to); map.getSource('full').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: D.filter((q, i) => i % 4 === 0).map(LL) } }); ok(map); });
      });
    }
    function setDone(s) { const n = Math.floor(s / DT), c = []; for (let i = 0; i <= n; i += 4) c.push(LL(D[i])); const q = at(s); c.push([q.lng, q.lat]); if (c.length < 2) c.push([q.lng + 1e-7, q.lat]); map.getSource('done').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: c } }); }
    function seek(v) {
      const s = rideAt(v), q = at(s), cam = camera(v, s, q);
      setDone(s);
      map.jumpTo({ center: [cam.lng, cam.lat], zoom: cam.zoom, pitch: cam.pitch, bearing: cam.bearing, padding: { top: Math.max(0, cam.pad), bottom: Math.max(0, -cam.pad), left: 0, right: 0 } });
      return new Promise(res => { let done = false; const f = () => { if (done) return; done = true; res({ s, q }); }; map.once('idle', f); setTimeout(f, 2500); map.triggerRepaint(); });
    }
    function destroy() { try { map && map.remove(); } catch (_) {} try { host && host.remove(); } catch (_) {} map = host = null; }
    return { V_END: () => V_END, mapUp, seek, draw, destroy, getMap: () => map };
  }

  /* make the MP4 frame by frame; draws each frame onto `cv` as it goes (the live preview). */
  async function make(r, cv, onP, isLive) {
    const info = window.PLStory.prep(r), acc = info.A || [232, 48, 74];
    const [ml, cfg, Mux, logo] = await Promise.all([window.m3Lib(), pickCodec(), loadMux(), window.PLStory.loadLogo(), loadRider()]);
    if (!cfg) throw new Error('no encoder');
    const st = Story(r, info, acc); await st.mapUp(ml);
    const x = cv.getContext('2d'), N = Math.ceil(st.V_END() * FPS);
    const muxer = new Mux.Muxer({ target: new Mux.ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
    let err = null; const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { err = e; } });
    enc.configure(cfg);
    try {
      for (let i = 0; i < N; i++) {
        if (isLive && !isLive()) throw new Error('closed');
        if (err) throw err;
        const v = i / FPS, f = await st.seek(v);
        st.draw(x, v, f.s, f.q, st.getMap(), logo);
        const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        enc.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
        while (enc.encodeQueueSize > 6) await new Promise(r2 => setTimeout(r2, 8));
        onP && onP((i + 1) / N);
      }
      await enc.flush(); if (err) throw err; muxer.finalize();
      return new Blob([muxer.target.buffer], { type: 'video/mp4' });
    } finally { try { enc.state !== 'closed' && enc.close(); } catch (_) {} st.destroy(); }
  }

  window.PLStory3D = { can, make, W, H, V_TARGET };
})();

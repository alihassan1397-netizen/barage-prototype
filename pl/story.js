/* Pitlean ride story (Pro, Ali 07:54Z Dec 16): an animated 1080x1920 story of one ride for Instagram, Strava style
   but "extremely premium". The route draws itself (coloured by lean), a lean gauge follows the rider round the route,
   the lean trace draws underneath, then distance, ride time, max lean and peak G land. No speed figures (Ali's rule).
   Recorded in the browser (canvas + MediaRecorder: MP4 on iPhone, WebM elsewhere) and handed to the share sheet,
   where Instagram Stories picks it up. "Save image" makes a still of the last frame. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const W = 1080, H = 1920, FPS = 30, DRAW0 = .9, DRAW1 = 5.9, END = 10.5;
  const SANS = 'Inter, system-ui, sans-serif', COND = '"Barlow Condensed", Inter, sans-serif';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const ph = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const hex2 = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  const durS = s => { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`; };

  let logo = null;
  function loadLogo() { if (logo) return Promise.resolve(logo); return new Promise(res => { const i = new Image(); i.onload = () => { logo = i; res(i); }; i.onerror = () => res(null); i.src = 'icons/icon-512.png'; }); }

  /* everything a frame needs, worked out once per ride */
  function prep(r) {
    const S = X().S || { bikes: [], places: [] };
    const acc = (window.PRO && PRO.accent()) || '#e8304a';
    const T0 = (r.track || []).filter(p => p && isFinite(p[0]) && isFinite(p[1]));
    const step = Math.max(1, Math.ceil(T0.length / 700)), T = T0.filter((p, i) => i % step === 0 || i === T0.length - 1);
    const la = T.map(p => p[0]), lo = T.map(p => p[1]);
    const lat0 = (Math.min(...la) + Math.max(...la)) / 2, kx = Math.cos(lat0 * Math.PI / 180);
    const xs = lo.map(v => v * kx), ys = la.map(v => -v);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const box = { x: 90, y: 430, w: 900, h: 780 };
    /* the route fits below the lean gauge (top right of the card) */
    const fa = { x: box.x + 80, y: box.y + 205, w: box.w - 160, h: box.h - 275 };
    const sc = Math.min(fa.w / Math.max(1e-9, maxX - minX), fa.h / Math.max(1e-9, maxY - minY));
    const ox = fa.x + fa.w / 2 - (minX + maxX) / 2 * sc, oy = fa.y + fa.h / 2 - (minY + maxY) / 2 * sc;
    const P = T.map((p, i) => [ox + xs[i] * sc, oy + ys[i] * sc, +p[4] || 0]);
    /* cumulative length so the head moves at an even pace */
    const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const maxLean = Math.max(1, ...P.map(p => Math.abs(p[2])));
    const bike = (S.bikes || []).find(b => b.id === r.bike);
    const place = (S.places || []).find(p => p.id === r.place);
    let title = (place && place.name) || '';
    try { if (X().rideTitle) title = X().rideTitle(r); } catch (_) {}
    if (!title) title = (Math.round((+r.km || 0) * 10) / 10) + ' km ride';
    const d = new Date(r.t0);
    const g = r.g ? +r.g : Math.max(0, ...(r.track || []).map(p => (+p[5] || 0) / 100));
    return { r, acc, A: hex2(acc), P, L, len: L[L.length - 1] || 1, box, maxLean, title,
      sub: `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}${bike ? ' · ' + (bike.nick || bike.name || [bike.make, bike.model].filter(Boolean).join(' ')) : ''}`,
      km: +r.km || 0, secs: +r.secs || 0, leanL: +r.leanL || 0, leanR: +r.leanR || 0, g, bg: null };
  }

  /* still layers: background glow, grain and the map card, drawn once */
  function bgLayer(D) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#08080a'; x.fillRect(0, 0, W, H);
    let gr = x.createRadialGradient(W * .5, 760, 40, W * .5, 760, 900); gr.addColorStop(0, `rgba(${D.A},.22)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    gr = x.createRadialGradient(W * .9, 1900, 10, W * .9, 1900, 900); gr.addColorStop(0, `rgba(${D.A},.12)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    /* map card */
    const b = D.box; x.save(); rr(x, b.x, b.y, b.w, b.h, 44); x.fillStyle = 'rgba(255,255,255,.035)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2; x.stroke(); x.clip();
    x.fillStyle = 'rgba(255,255,255,.07)'; for (let yy = b.y + 30; yy < b.y + b.h; yy += 44) for (let xx = b.x + 30; xx < b.x + b.w; xx += 44) { x.beginPath(); x.arc(xx, yy, 1.6, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(255,255,255,.045)'; x.lineWidth = 2; const cx = b.x + b.w * .5, cy = b.y + b.h * .5;
    for (let k = 1; k < 9; k++) { x.beginPath(); x.ellipse(cx + k * 9, cy - k * 6, k * 70, k * 52, -.35, 0, 7); x.stroke(); }
    x.restore();
    /* grain */
    const n = x.getImageData(0, 0, W, H), a = n.data; let s = 1234567;
    for (let i = 0; i < a.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = (s >> 16 & 31) - 15; a[i] += v; a[i + 1] += v; a[i + 2] += v; }
    x.putImageData(n, 0, 0);
    return c;
  }
  function rr(x, X0, Y0, w, h, r) { x.beginPath(); x.moveTo(X0 + r, Y0); x.arcTo(X0 + w, Y0, X0 + w, Y0 + h, r); x.arcTo(X0 + w, Y0 + h, X0, Y0 + h, r); x.arcTo(X0, Y0 + h, X0, Y0, r); x.arcTo(X0, Y0, X0 + w, Y0, r); x.closePath(); }
  function txt(x, s, X0, Y0, font, col, al, alpha, ls) { x.save(); x.globalAlpha = alpha == null ? 1 : alpha; x.font = font; x.fillStyle = col; x.textAlign = al || 'left'; x.textBaseline = 'alphabetic'; if (ls != null && 'letterSpacing' in x) x.letterSpacing = ls + 'px'; x.fillText(s, X0, Y0); x.restore(); }
  function fit(x, s, font, max) { x.font = font; if (x.measureText(s).width <= max) return s; while (s.length > 3 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }

  /* one frame at time t (seconds) */
  function frame(x, D, t) {
    if (!D.bg) D.bg = bgLayer(D);
    x.drawImage(D.bg, 0, 0);
    const W0 = '#ffffff', A = D.A;
    /* header */
    const hA = out(ph(t, .05, .8)), hy = (1 - hA) * -30;
    if (logo) { x.save(); x.globalAlpha = hA; rr(x, 90, 96 + hy, 88, 88, 24); x.clip(); x.drawImage(logo, 90, 96 + hy, 88, 88); x.restore(); }
    txt(x, 'Pitlean', 200, 156 + hy, `800 46px ${SANS}`, W0, 'left', hA, -1);
    txt(x, 'RIDE STORY', 990, 152 + hy, `700 26px ${SANS}`, `rgba(${A},1)`, 'right', hA, 4);
    const tA = out(ph(t, .3, 1.2));
    txt(x, fit(x, D.title, `800 76px ${SANS}`, 900), 90, 300 + (1 - tA) * 24, `800 76px ${SANS}`, W0, 'left', tA, -2);
    txt(x, D.sub, 90, 360 + (1 - tA) * 24, `500 34px ${SANS}`, '#9a9aa2', 'left', tA);

    /* route: faint full line, then the drawn part coloured by lean, glow, head */
    const P = D.P, mA = out(ph(t, .5, 1.2));
    if (P.length > 1) {
      x.save(); x.globalAlpha = .16 * mA; x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineJoin = x.lineCap = 'round';
      x.beginPath(); P.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); x.restore();
      const k = ease(ph(t, DRAW0, DRAW1)), target = k * D.len;
      let i = 1; while (i < P.length && D.L[i] < target) i++;
      const j = Math.min(i, P.length - 1), f = D.L[j] > D.L[j - 1] ? clamp((target - D.L[j - 1]) / (D.L[j] - D.L[j - 1]), 0, 1) : 1;
      const hx = P[j - 1][0] + (P[j][0] - P[j - 1][0]) * f, hy2 = P[j - 1][1] + (P[j][1] - P[j - 1][1]) * f, curLean = P[j - 1][2] + (P[j][2] - P[j - 1][2]) * f;
      if (k > 0) {
        x.save(); x.lineJoin = x.lineCap = 'round';
        /* glow pass */
        x.shadowColor = `rgba(${A},.9)`; x.shadowBlur = 34; x.strokeStyle = `rgba(${A},.55)`; x.lineWidth = 16;
        x.beginPath(); x.moveTo(P[0][0], P[0][1]); for (let q = 1; q < j; q++) x.lineTo(P[q][0], P[q][1]); x.lineTo(hx, hy2); x.stroke();
        x.shadowBlur = 0;
        /* lean-coloured core, in short runs */
        x.lineWidth = 8; const W3 = [255, 255, 255];
        for (let q = 1; q <= j; q++) {
          const a0 = P[q - 1], a1 = q === j ? [hx, hy2] : P[q];
          x.strokeStyle = mix(W3, A, clamp(Math.abs(P[q][2]) / Math.max(25, D.maxLean), 0, 1));
          x.beginPath(); x.moveTo(a0[0], a0[1]); x.lineTo(a1[0], a1[1]); x.stroke();
        }
        x.restore();
        /* start flag + head */
        x.fillStyle = '#fff'; x.beginPath(); x.arc(P[0][0], P[0][1], 11, 0, 7); x.fill();
        x.strokeStyle = '#08080a'; x.lineWidth = 4; x.stroke();
        const pulse = 1 + .25 * Math.sin(t * 7);
        x.save(); x.shadowColor = `rgba(${A},1)`; x.shadowBlur = 40; x.fillStyle = `rgba(${A},1)`; x.beginPath(); x.arc(hx, hy2, 15 * pulse, 0, 7); x.fill(); x.restore();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(hx, hy2, 7, 0, 7); x.fill();
        if (k >= 1) { x.fillStyle = `rgba(${A},1)`; x.beginPath(); x.arc(P[P.length - 1][0], P[P.length - 1][1], 12, 0, 7); x.fill(); }
      }
      /* lean gauge in the map card: follows the rider, settles on the max */
      const gA = out(ph(t, .8, 1.5)); const settle = ph(t, DRAW1, DRAW1 + .8);
      const lv = settle > 0 ? curLean + ((curLean < 0 ? -D.leanL : D.leanR) - curLean) * out(settle) : curLean;
      gauge(x, D, D.box.x + D.box.w - 120, D.box.y + 112, gA, lv);
    }

    /* distance */
    const dA = out(ph(t, 4.9, 5.8)), km = D.km * out(ph(t, 5.0, 6.9));
    txt(x, 'DISTANCE', 90, 1300 + (1 - dA) * 30, `700 28px ${SANS}`, '#8d8d95', 'left', dA, 4);
    const big = `italic 800 230px ${COND}`, kmS = km.toFixed(1);
    x.save(); x.font = big; const bw = x.measureText(kmS).width; x.restore();
    txt(x, kmS, 82, 1500 + (1 - dA) * 50, big, '#fff', 'left', dA, -4);
    txt(x, 'km', 82 + bw + 18, 1500 + (1 - dA) * 50, `italic 800 84px ${COND}`, `rgba(${A},1)`, 'left', dA);
    /* shine across the number once it lands */
    const sh = ph(t, 7.1, 8.1);
    if (sh > 0 && sh < 1) { const sx = 60 + sh * (bw + 260);
      x.save(); x.beginPath(); x.rect(70, 1300, bw + 40, 220); x.clip(); const lg = x.createLinearGradient(sx - 90, 1300, sx + 90, 1520); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.35)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      x.globalCompositeOperation = 'overlay'; x.fillStyle = lg; x.fillRect(sx - 90, 1300, 180, 220); x.restore(); }

    /* three stats */
    const cols = [['RIDE TIME', durS(D.secs)], ['MAX LEAN L · R', `${D.leanL}° · ${D.leanR}°`], ['PEAK G', D.g ? D.g.toFixed(2) + ' G' : '–']];
    cols.forEach((c, i) => {
      const a = out(ph(t, 5.6 + i * .18, 6.4 + i * .18)), cx = 90 + i * 310, yy = (1 - a) * 36;
      x.save(); x.globalAlpha = a; x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(cx, 1560 + yy, 2, 112); x.restore();
      txt(x, c[0], cx + 24, 1596 + yy, `700 24px ${SANS}`, '#8d8d95', 'left', a, 3);
      txt(x, c[1], cx + 24, 1660 + yy, `italic 800 66px ${COND}`, '#fff', 'left', a);
    });

    /* lean trace strip, drawn in step with the route */
    const sA = out(ph(t, .9, 1.6)), k2 = ease(ph(t, DRAW0, DRAW1));
    if (P.length > 1) {
      const y0 = 1760, h = 70, x0 = 90, w = 900, n = P.length, upto = Math.max(1, Math.floor(k2 * (n - 1)));
      x.save(); x.globalAlpha = sA; x.strokeStyle = 'rgba(255,255,255,.12)'; x.setLineDash([6, 8]); x.lineWidth = 2; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + w, y0); x.stroke(); x.setLineDash([]);
      x.strokeStyle = `rgba(${A},1)`; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath();
      for (let q = 0; q <= upto; q++) { const px = x0 + q / (n - 1) * w, py = y0 - P[q][2] / D.maxLean * h * .5; q ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke(); x.restore();
      txt(x, 'LEAN THROUGH THE RIDE', 90, 1838, `700 22px ${SANS}`, '#6f6f77', 'left', sA, 3);
    }
    /* footer */
    const fA = out(ph(t, 7.4, 8.4));
    txt(x, 'pitlean.com', 990, 1838, `700 26px ${SANS}`, '#fff', 'right', fA, 1);
  }
  function gauge(x, D, cx, cy, a, lean) {
    if (a <= 0) return; const A = D.A, R = 62;
    x.save(); x.globalAlpha = a;
    x.fillStyle = 'rgba(8,8,10,.72)'; x.beginPath(); x.arc(cx, cy, R + 24, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 10; x.lineCap = 'round';
    x.beginPath(); x.arc(cx, cy, R, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    const mx = 60, k = clamp(lean / mx, -1, 1), mid = Math.PI * 1.5, ang = mid + k * Math.PI * .4;
    x.strokeStyle = `rgba(${A},1)`; x.beginPath(); x.arc(cx, cy, R, Math.min(mid, ang), Math.max(mid, ang)); x.stroke();
    x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ang) * (R - 16), cy + Math.sin(ang) * (R - 16)); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill();
    txt(x, Math.round(Math.abs(lean)) + '°', cx, cy + 40, `italic 800 40px ${COND}`, '#fff', 'center');
    txt(x, lean < -.5 ? 'LEFT' : lean > .5 ? 'RIGHT' : 'LEAN', cx, cy + 64, `700 15px ${SANS}`, '#8d8d95', 'center', 1, 3);
    x.restore();
  }

  /* ---------- recording + sharing ---------- */
  function mime() {
    if (!window.MediaRecorder) return '';
    for (const m of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) {} }
    return '';
  }
  /* record the story on a visible canvas in real time; the preview IS the recording, so the phone draws it once */
  function record(c, D, onP) {
    return new Promise((res, rej) => {
      const m = mime(); if (!m || !c.captureStream) return rej(new Error('no-video'));
      const x = c.getContext('2d'); frame(x, D, 0);
      let stream, rec; try { stream = c.captureStream(FPS); rec = new MediaRecorder(stream, { mimeType: m, videoBitsPerSecond: 12e6 }); } catch (e) { return rej(e); }
      const parts = [];
      rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
      rec.onstop = () => res(new Blob(parts, { type: m.split(';')[0] }));
      rec.onerror = e => rej(e.error || new Error('Recording failed'));
      rec.start(250);
      const t0 = performance.now();
      const tick = () => {
        if (!c.isConnected) { try { rec.stop(); } catch (_) {} return; }
        const t = (performance.now() - t0) / 1000;
        frame(x, D, Math.min(t, END)); onP && onP(Math.min(1, t / END));
        if (t < END + .25) requestAnimationFrame(tick); else rec.stop();
      };
      requestAnimationFrame(tick);
    });
  }
  const pngOf = D => new Promise(res => { const c = document.createElement('canvas'); c.width = W; c.height = H; frame(c.getContext('2d'), D, END); c.toBlob(b => res(b), 'image/png'); });
  const b64 = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(blob); });
  /* opens the phone's share sheet (Instagram, WhatsApp, Save Video / Save Image to Photos...). Must run straight from the tap. */
  function shareNow(file, title) {
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title }).then(() => 'shared', e => e && e.name === 'AbortError' ? 'cancel' : Promise.reject(e));
    const N = window.__PLN; let h = null; try { h = window.webkit && webkit.messageHandlers && webkit.messageHandlers.pl; } catch (_) {}
    if (N && N.native && h) { /* Pitlean iPhone app without Web Share: hand the file to the app's own share sheet */
      return b64(file).then(d => { h.postMessage({ t: 'share', name: file.name, mime: file.type, b64: d }); return 'shared'; });
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return Promise.resolve('saved');
  }
  const slug = D => (D.title || 'ride').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ride';

  const css = document.createElement('style');
  css.textContent = `
  .stypg .stcv{display:block;height:min(54vh,600px);width:auto;max-width:100%;aspect-ratio:9/16;margin:14px auto 0;border-radius:26px;background:#08080a;box-shadow:0 24px 60px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08)}
  .stypg .stfm{display:flex;gap:6px;margin:18px auto 0;padding:4px;border-radius:999px;background:#1a1a1e;width:max-content}
  .stypg .stfm button{border:0;border-radius:999px;padding:10px 22px;background:none;color:#a0a0a8;font:700 14px/1 var(--sans,Inter,system-ui);cursor:pointer}
  .stypg .stfm button.on{background:#fff;color:#111}
  .stypg .stgo{width:100%;margin-top:14px;padding:17px;font-size:16px;gap:10px;position:relative;overflow:hidden}
  .stypg .stgo svg{width:19px;height:19px}
  .stypg .stgo[disabled]{opacity:.75}
  .stypg .stgo i{position:absolute;left:0;bottom:0;height:3px;width:0;background:#e8304a;transition:width .25s linear}
  .stypg .stn{text-align:center;color:#8d8d95;font:500 13px/1.45 var(--sans,Inter,system-ui);margin:12px 4px 0}`;
  document.head.appendChild(css);

  const SHARE_I = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/></svg>';
  async function open(r) {
    if (!r || !r.track || r.track.length < 3 || !window.UI) return;
    try { await Promise.all([loadLogo(), document.fonts && document.fonts.load(`italic 800 60px "Barlow Condensed"`), document.fonts && document.fonts.load(`800 40px Inter`)]); } catch (_) {}
    const D = prep(r);
    /* 3D story (pl/story3d.js, Ali Dec 19) when the phone can encode it; otherwise the 2D story below */
    let use3d = false; try { use3d = !!(window.PLStory3D && await PLStory3D.can()); } catch (_) {}
    const canVideo = use3d || (!!mime() && !!HTMLCanvasElement.prototype.captureStream);
    let raf = 0, fmt = canVideo ? 'video' : 'photo', vid = null, img = null, prog = 0, failed = false, vidURL = null;
    UI.page(`${UI.backBar('Ride')}<h1 class="t2">Share ride story</h1><p class="hsub">Your ride as an animated story, ready for Instagram.</p>
      <canvas class="stcv" width="${W}" height="${H}" data-noswipe></canvas>
      ${canVideo ? `<div class="stfm" role="group" aria-label="Format"><button type="button" data-fm="video" class="on">Video</button><button type="button" data-fm="photo">Photo</button></div>` : ''}
      <button class="btn wh stgo" id="stGo" type="button">${SHARE_I}<span>Share</span><i></i></button>
      <p class="stn">Pick Instagram, WhatsApp or any app, or choose Save to keep it in Photos.</p>`,
    { cls: 'stypg', bar: false, down: true, wire: (m, rec) => {
      const cv = m.querySelector('.stcv'), x = cv.getContext('2d'), go = m.querySelector('#stGo'), lbl = go.querySelector('span'), bar = go.querySelector('i'), toast = X().toast || (() => {});
      const name = ext => `pitlean-${slug(D)}.${ext}`;
      const ui = () => {
        const wantV = fmt === 'video' && !failed;
        const ready = wantV ? !!vid : !!img;
        go.disabled = !ready; lbl.textContent = ready ? (wantV ? 'Share video' : 'Share photo') : wantV ? `Making your video… ${Math.round(prog * 100)}%` : 'Getting your photo ready…';
        bar.style.width = wantV && !vid ? Math.round(prog * 100) + '%' : '0';
      };
      /* after the first pass the preview keeps looping */
      const loop = () => { if (!cv.isConnected) return; const t0 = performance.now(); const f = () => { if (!cv.isConnected) return; const t = ((performance.now() - t0) / 1000) % (END + 1.2); frame(x, D, Math.min(t, END)); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); };
      const record2d = () => {
        pngOf(D).then(b => { if (b) img = new File([b], name('png'), { type: 'image/png' }); ui(); });
        if (!mime() || !HTMLCanvasElement.prototype.captureStream) { failed = true; fmt = 'photo'; const t = m.querySelector('.stfm'); t && t.remove(); ui(); loop(); return; }
        record(cv, D, p => { if (Math.round(p * 100) !== Math.round(prog * 100)) { prog = p; ui(); } })
          .then(b => { vid = new File([b], name(b.type.includes('mp4') ? 'mp4' : 'webm'), { type: b.type }); ui(); loop(); })
          .catch(() => { failed = true; fmt = 'photo'; const t = m.querySelector('.stfm'); t && t.remove(); ui(); loop(); });
      };
      if (use3d) {
        PLStory3D.make(r, cv, p => { if (Math.round(p * 100) !== Math.round(prog * 100)) { prog = p; ui(); } }, () => cv.isConnected)
          .then(b => {
            vid = new File([b], name('mp4'), { type: 'video/mp4' });
            cv.toBlob(pb => { if (pb) img = new File([pb], name('png'), { type: 'image/png' }); ui(); }, 'image/png');
            /* the finished video loops in place of the canvas */
            const ve = document.createElement('video'); ve.className = 'stcv'; ve.muted = true; ve.loop = true; ve.autoplay = true; ve.playsInline = true; ve.setAttribute('playsinline', ''); ve.setAttribute('data-noswipe', '');
            ve.src = vidURL = URL.createObjectURL(b); cv.replaceWith(ve); ve.play().catch(() => {}); ui();
          })
          .catch(e => { if (!cv.isConnected) return; console.warn('3D story failed, using 2D', e); prog = 0; record2d(); });
      } else if (canVideo) record2d();
      else pngOf(D).then(b => { if (b) img = new File([b], name('png'), { type: 'image/png' }); ui(); loop(); });
      m.querySelectorAll('[data-fm]').forEach(b => b.onclick = () => { fmt = b.dataset.fm; m.querySelectorAll('[data-fm]').forEach(y => y.classList.toggle('on', y === b)); ui(); });
      go.onclick = () => {
        const f = fmt === 'video' && !failed ? vid : img; if (!f) return;
        shareNow(f, D.title).then(res => { if (res === 'saved') toast(f.type.startsWith('video') ? 'Story video saved' : 'Story photo saved'); })
          .catch(() => toast('Could not open sharing. Try again.'));
      };
      ui();
    }, onClose: () => { cancelAnimationFrame(raf); if (vidURL) setTimeout(() => URL.revokeObjectURL(vidURL), 3000); } });
  }

  window.PLStory = { open, frame, prep, loadLogo, W, H, END };
})();

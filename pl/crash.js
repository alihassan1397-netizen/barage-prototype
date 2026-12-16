/* Pitlean crash detection + SOS (Ali 10:58Z Dec 16).
   During a real ride we watch the phone's motion sensors and GPS. A crash = a hard impact while riding, followed by
   the bike going down (phone tipped far from its riding angle) or the bike coming to a sudden stop.
   Then the whole screen pulses red: "Crash detected" and a 10 second countdown. The top quarter is a big "I'm good"
   button (dismiss). The bottom of the screen is "Report now". At 0, or on Report now, the crash and its location go on
   the Pitlean map for the community (reports, kind crash) and a "Crash reported" popup shows.
   Riders nearby get a "Crash detected nearby" popup with "Show on map".
   The popup after a report has a "Call 999 · Police" and "Call 998 · Ambulance" buttons (Ali 11:10-11:11Z Dec 16): the rider taps it, nothing dials by itself.
   Test: "Test crash alert" button on the Test sensors screen only (Ali 12:09Z), PLCrash.test() or ?sos=test. A test never posts anything. */
(function () {
  'use strict';
  const G = 9.81;
  const CFG = {
    rideMin: 20 / 3.6,      // the bike was doing at least 20 km/h in the last 15 s
    stopMax: 6 / 3.6,       // and is now nearly stopped
    impact: 3.2,            // g of linear acceleration (bumps and potholes on a mounted phone stay well under this)
    hardImpact: 4.5,        // a hit this hard needs only the sudden stop, not the bike down
    downDeg: 60,            // phone tipped this far from its riding angle = bike down / phone thrown
    downMs: 1500,
    stopMs: 2500,
    windowMs: 12000,        // after an impact, how long we wait for the stop / bike down
    quietMs: 90000,         // after "I'm good", no new alert for this long
    count: 10,
    nearKm: 25,             // riders closer than this see the community popup
    freshMin: 20
  };
  const dbg = () => { try { return window.BRG_DBG ? BRG_DBG() : null; } catch (_) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hav = (a, b, c, d) => { const r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r, h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2; return 12742e3 * Math.asin(Math.sqrt(h)); };
  const ago = t => { const m = Math.round((Date.now() - Date.parse(t)) / 6e4); return m < 1 ? 'just now' : m + ' min ago'; };
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const toast = t => { const e = document.getElementById('toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
  const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (_) {} try { window.webkit && webkit.messageHandlers && webkit.messageHandlers.pl && webkit.messageHandlers.pl.postMessage({ t: 'haptic', k: 'heavy' }); } catch (_) {} };

  const css = `
  .plsos{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;color:#fff;font-family:var(--sans,Inter,-apple-system,system-ui,sans-serif);
    background:#c40018;animation:plsosP 1s ease-in-out infinite;touch-action:none;-webkit-user-select:none;user-select:none;opacity:0;transition:opacity .18s}
  .plsos.on{opacity:1}
  @keyframes plsosP{0%,100%{background:#a80014}50%{background:#ff1f3a}}
  .plsos .good{flex:0 0 25%;min-height:150px;margin:calc(env(safe-area-inset-top,0px) + 12px) 14px 0;border:0;border-radius:28px;background:#fff;color:#0b0b0d;
    font:800 clamp(34px,9vw,52px)/1 var(--sans,Inter,-apple-system,system-ui,sans-serif);letter-spacing:-.01em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;
    box-shadow:0 12px 40px rgba(0,0,0,.35);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .12s}
  .plsos .good small{font:600 15px/1.2 var(--sans,Inter,sans-serif);color:#5a5a60;letter-spacing:0}
  .plsos .good:active{transform:scale(.97)}
  .plsos .mid{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10px 20px;gap:6px}
  .plsos .ic{width:64px;height:64px;animation:plsosI 1s ease-in-out infinite}
  @keyframes plsosI{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
  .plsos h1{margin:4px 0 0;font:900 italic clamp(40px,11vw,64px)/1 'Barlow Condensed',Barlow,var(--sans,Inter),sans-serif;text-transform:uppercase;letter-spacing:.01em}
  .plsos .lbl{font:600 16px/1.35 var(--sans,Inter,sans-serif);opacity:.92;max-width:320px}
  .plsos .num{font:900 italic clamp(110px,34vw,190px)/.9 'Barlow Condensed',Barlow,var(--sans,Inter),sans-serif;font-variant-numeric:tabular-nums;text-shadow:0 8px 30px rgba(0,0,0,.25)}
  .plsos .num.tk{animation:plsosN .5s ease-out}
  @keyframes plsosN{from{transform:scale(1.25);opacity:.4}}
  .plsos .rep{flex:0 0 26%;min-height:140px;border:0;margin:0;background:rgba(0,0,0,.55);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
    padding-bottom:env(safe-area-inset-bottom,0px);font:800 clamp(28px,7.5vw,40px)/1 var(--sans,Inter,sans-serif);cursor:pointer;-webkit-tap-highlight-color:transparent;border-top:2px solid rgba(255,255,255,.25)}
  .plsos .rep small{font:600 14px/1.2 var(--sans,Inter,sans-serif);opacity:.8}
  .plsos .rep:active{background:rgba(0,0,0,.72)}
  .plsos .tst{background:#0b0b0d;color:#ffd400;font:800 11px/1 var(--sans,Inter,sans-serif);
    padding:5px 9px;border-radius:99px;letter-spacing:.06em;z-index:2}
  .plsos.sent{animation:none;background:#a80014}
  .plcp{position:fixed;inset:0;z-index:2147483001;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.6);opacity:0;transition:opacity .2s}
  .plcp.on{opacity:1}
  .plcp .cd{width:100%;max-width:360px;background:#1a1a1e;border-radius:24px;padding:22px 20px 18px;color:#f4f4f5;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6);
    border:1.5px solid #ff2d3d;transform:scale(.92);transition:transform .25s cubic-bezier(.34,1.4,.5,1)}
  .plcp.on .cd{transform:scale(1)}
  .plcp .bd{width:62px;height:62px;margin:0 auto 10px;border-radius:50%;background:#ff2d3d;display:flex;align-items:center;justify-content:center;animation:plsosI 1.2s ease-in-out infinite}
  .plcp .bd svg{width:34px;height:34px}
  .plcp .wh{all:unset;display:flex;flex-direction:column;align-items:center;gap:3px;margin:0 auto 12px;cursor:pointer}
  .plcp .wh .av{position:relative;width:84px;height:84px;border-radius:50%;padding:3px;background:#ff2d3d;animation:plsosI 1.2s ease-in-out infinite}
  .plcp .wh .av img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:3px solid #1a1a1e;box-sizing:border-box}
  .plcp .wh .av i{position:absolute;right:-4px;bottom:-4px;width:32px;height:32px;border-radius:50%;background:#ff2d3d;border:3px solid #1a1a1e;display:flex;align-items:center;justify-content:center;box-sizing:border-box}
  .plcp .wh .av i svg{width:16px;height:16px}
  .plcp .wh b{font:800 18px/1.2 var(--sans,Inter,sans-serif);color:#fff;margin-top:6px}
  .plcp .wh small{font:500 13px/1.2 var(--sans,Inter,sans-serif);color:#9a9aa2}
  .plcp .h{display:block;margin:0 0 6px;font:800 22px/1.15 var(--sans,Inter,sans-serif);color:#f4f4f5;text-transform:none;letter-spacing:0;white-space:normal}
  .plcp .t{display:block;margin:0 0 16px;font:500 15px/1.4 var(--sans,Inter,sans-serif);color:#b8b8bf;white-space:normal;text-transform:none}
  .plcp .bs{display:flex;flex-direction:column;gap:9px}
  .plcp button{width:100%;height:50px;border:0;border-radius:99px;font:700 16px/1 var(--sans,Inter,sans-serif);cursor:pointer}
  .plcp .p0{display:flex;align-items:center;justify-content:center;gap:8px;height:54px;border-radius:99px;background:#ff2d3d;color:#fff;text-decoration:none;font:800 17px/1 var(--sans,Inter,sans-serif);-webkit-tap-highlight-color:transparent}
  .plcp .p0 svg{width:20px;height:20px}
  .plcp .p0b{background:#3a1015;border:1.5px solid #ff2d3d}
  .plcp .p1{background:#fff;color:#0b0b0d}.plcp .p2{background:#28282d;color:#f4f4f5}
  #rec .rsosT{display:flex;align-items:center;justify-content:center;gap:8px;flex:0 0 auto;width:100%;height:44px;margin:10px 0 0;border:1.5px solid #ff2d3d;border-radius:99px;
    background:rgba(255,45,61,.1);color:#ff4d5c;font:700 15px/1 var(--sans,Inter,sans-serif);cursor:pointer;-webkit-tap-highlight-color:transparent}
  #rec .rsosT:active{background:rgba(255,45,61,.22)}
  .plcpin{display:flex;flex-direction:column;align-items:center;cursor:pointer;z-index:5}
  .plcpin .bub{display:flex;align-items:center;gap:8px;background:#ff2d3d;color:#fff;border-radius:14px;padding:8px 12px 7px;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.5);margin-bottom:8px;position:relative;white-space:nowrap;animation:plcpB .35s cubic-bezier(.34,1.5,.5,1)}
  .plcpin .bub::after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:#ff2d3d}
  .plcpin .bub img{width:34px;height:34px;border-radius:50%;object-fit:cover;border:2px solid #fff;flex:none}
  .plcpin .bub>div{text-align:left}
  .plcpin .bub b{display:block;font:800 15px/1.1 var(--sans,Inter,sans-serif)}
  .plcpin .bub span{display:block;font:600 12px/1.2 var(--sans,Inter,sans-serif);opacity:.9;margin-top:2px}
  .plcpin.min .bub{display:none}
  .plcpin i{display:block;width:18px;height:18px;border-radius:50%;background:#ff2d3d;border:3px solid #fff;margin-bottom:-9px;animation:plcpR 1.2s ease-out infinite}
  @keyframes plcpR{0%{box-shadow:0 0 0 0 rgba(255,45,61,.7)}100%{box-shadow:0 0 0 22px rgba(255,45,61,0)}}
  @keyframes plcpB{from{transform:scale(.4);opacity:0}}
  .plcp.bot{align-items:flex-end;padding-bottom:calc(env(safe-area-inset-bottom,0px) + 18px);background:linear-gradient(transparent 35%,rgba(0,0,0,.55))}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3.5L22 20.5H2z"/><path d="M12 10v4.5M12 17.6v.1"/></svg>';

  const PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2"/></svg>';

  /* ---------- detection ---------- */
  const S = { spd: [], imp: null, downT: 0, stopT: 0, quiet: 0, gl: null, lastSpd: 0 };
  function ride() { const d = dbg(); const R = d && d.R; return R && R.on && !R.demo && !R.test ? R : null; }
  function uprightOf(R) { return (R.mc && R.mc.u) || R.u || null; }

  /* GPS speed history (sampled twice a second while riding) */
  setInterval(() => {
    const R = ride(); const now = Date.now();
    if (!R) { S.spd.length = 0; S.imp = null; return; }
    S.spd.push([now, R.speed || 0]);
    while (S.spd.length && now - S.spd[0][0] > 15000) S.spd.shift();
    check(now, R);
  }, 500);
  const peak = () => S.spd.reduce((m, x) => Math.max(m, x[1]), 0);

  function onMotion(e) {
    const R = ride(); if (!R || sos) return;
    const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
    const a = e.acceleration; const now = Date.now();
    let lin, gr;
    if (a && a.x != null && isFinite(a.x)) { lin = Math.hypot(a.x, a.y, a.z) / G; gr = nrm([g.x - a.x, g.y - a.y, g.z - a.z]); }
    else {
      const gn = nrm([g.x, g.y, g.z]); S.gl = S.gl ? nrm(S.gl.map((x, i) => x + (gn[i] - x) * .06)) : gn; gr = S.gl;
      lin = Math.abs(Math.hypot(g.x, g.y, g.z) / G - 1);
    }
    if (lin >= CFG.impact && peak() >= CFG.rideMin && now > S.quiet) {
      if (!S.imp || now - S.imp.t > CFG.windowMs) S.imp = { t: now, g: lin };
      else S.imp.g = Math.max(S.imp.g, lin);
    }
    const u = uprightOf(R);
    if (u) {
      const ang = Math.acos(Math.max(-1, Math.min(1, gr[0] * u[0] + gr[1] * u[1] + gr[2] * u[2]))) * 180 / Math.PI;
      if (ang >= CFG.downDeg) { if (!S.downT) S.downT = now; } else S.downT = 0;
    }
  }
  window.addEventListener('devicemotion', onMotion);

  function check(now, R) {
    if (sos || !S.imp) return;
    if (now - S.imp.t > CFG.windowMs) { S.imp = null; return; }
    const slow = (R.speed || 0) <= CFG.stopMax;
    if (slow) { if (!S.stopT) S.stopT = now; } else S.stopT = 0;
    // still riding along well after the hit = it was a bump
    if (now - S.imp.t > 5000 && (R.speed || 0) > 15 / 3.6) { S.imp = null; return; }
    const down = S.downT && now - S.downT >= CFG.downMs;
    const stopped = S.stopT && now - S.stopT >= CFG.stopMs;
    if ((down && (slow || now - S.imp.t > 4000)) || (stopped && S.imp.g >= CFG.hardImpact)) {
      const why = { g: +S.imp.g.toFixed(1), down: !!down, stopped: !!stopped };
      S.imp = null; S.downT = 0; S.stopT = 0;
      open(false, why);
    }
  }

  /* ---------- SOS screen ---------- */
  let sos = null;
  function beep(hi) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ac = beep.ac || (beep.ac = new AC()); if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), v = ac.createGain(); o.type = 'square'; o.frequency.value = hi ? 1320 : 880;
      v.gain.setValueAtTime(.0001, ac.currentTime); v.gain.exponentialRampToValueAtTime(.25, ac.currentTime + .02); v.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + .35);
      o.connect(v); v.connect(ac.destination); o.start(); o.stop(ac.currentTime + .4);
    } catch (_) {}
  }
  function open(test, why) {
    if (sos) return;
    const el = document.createElement('div'); el.className = 'plsos'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-live', 'assertive');
    el.setAttribute('aria-label', 'Crash detected');
    el.innerHTML = `<button class="good" type="button" data-good>I'm good<small>Tap to cancel the alert</small></button>
      <div class="mid">${test ? '<span class="tst">TEST · NOTHING IS SENT</span>' : ''}<div class="ic">${WARN}</div><h1>Crash detected</h1>
        <div class="lbl" data-lbl>Reporting your crash and location, then calling 999 in</div>
        <div class="num" data-n>${CFG.count}</div></div>
      <button class="rep" type="button" data-rep>Report now<small>Send the alert straight away</small></button>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    sos = { el, test, why, n: CFG.count, t: 0, done: false };
    el.querySelector('[data-good]').addEventListener('click', good);
    el.querySelector('[data-rep]').addEventListener('click', () => send());
    vib([400, 150, 400]); beep(true);
    sos.t = setInterval(tick, 1000);
    try { window.dispatchEvent(new CustomEvent('pl:crash', { detail: { test, why } })); } catch (_) {}
  }
  function tick() {
    if (!sos || sos.done) return;
    sos.n--;
    const n = sos.el.querySelector('[data-n]'); n.textContent = Math.max(0, sos.n); n.classList.remove('tk'); void n.offsetWidth; n.classList.add('tk');
    vib([250]); beep(sos.n <= 3);
    if (sos.n <= 0) send(true);
  }
  function close() {
    if (!sos) return; const el = sos.el; clearInterval(sos.t); sos = null;
    el.classList.remove('on'); setTimeout(() => el.remove(), 200);
  }
  function good() {
    if (!sos || sos.done) return;
    S.quiet = Date.now() + CFG.quietMs; close(); vib([30]); toast("Glad you're OK. Alert cancelled");
  }
  function where() {
    const d = dbg(), R = d && d.R;
    if (R && R.here) return Promise.resolve({ lat: R.here[0], lng: R.here[1] });
    return new Promise(ok => {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 20000 });
    });
  }
  async function send(auto) {
    if (!sos || sos.done) return;
    sos.done = true; clearInterval(sos.t);
    const s = sos; s.el.classList.add('sent');
    s.el.querySelector('[data-n]').textContent = '';
    s.el.querySelector('[data-lbl]').textContent = s.test ? 'Test: nothing was sent' : 'Sending your crash alert…';
    s.el.querySelector('[data-good]').disabled = true; s.el.querySelector('[data-rep]').disabled = true;
    vib([600]);
    let ok = false, msg = '';
    const pos = await where();
    if (s.test) { ok = true; }
    else if (!pos) { msg = 'We could not get your location. Turn on location so riders can find you.'; }
    else {
      const c = window.PL && PL.client;
      if (!c || !PL.user) msg = 'Crash alerts need a Pitlean account.';
      else {
        try {
          const { error } = await c.from('reports').insert({ kind: 'crash', lat: pos.lat, lng: pos.lng });
          if (error) throw error; ok = true;
          try { localStorage.setItem('pl:crashMine', JSON.stringify({ t: Date.now(), lat: pos.lat, lng: pos.lng })); } catch (_) {}
        } catch (e) { msg = /too many/i.test((e && e.message) || '') ? 'You sent many reports in the last hour, so this one was refused.' : 'No connection. The alert was not sent.'; }
      }
    }
    close();
    const card = () => ok ? popup({
      title: 'Crash detected',
      text: s.test ? 'This was a test. In a real crash, your crash and location now show on the Pitlean map for riders near you.'
        : 'Your crash and location are now on the Pitlean map. Riders near you can see it and come to help.',
      b1: 'OK', b2: null, call: true, test: s.test, bottom: !!pos
    }) : popup({ title: 'Alert not sent', text: msg, b1: 'Try again', f1: () => open(s.test, s.why), b2: 'Close', call: true, test: s.test });
    if (ok && pos && !s.test) {
      showOnMap(pos.lat, pos.lng, s.test ? 'Test · your location' : 'Your location · just now', () => { card(); autoCall(); });
    } else { card(); autoCall(); }
    /* Ali 11:12Z: no answer for 10 s = call 999 anyway. iPhone never dials by itself: this opens the "Call 999" prompt
       (one tap, by the rider or anyone next to them). Not on Report now (the rider is awake and has the buttons). */
    function autoCall() {
      if (!auto) return;
      if (s.test) { toast('Test: in a real crash this now opens a call to 999'); return; }
      try { const a = document.createElement('a'); a.href = 'tel:999'; document.body.appendChild(a); a.click(); a.remove(); } catch (_) {}
    }
  }

  /* ---------- who crashed (Ali 11:51Z: show the rider's profile with the crash) ---------- */
  const RID = () => { try { return (window.PLX && PLX.RIDERS) || []; } catch (_) { return []; } };
  async function who(uid) {
    if (!uid) return null;
    let r = RID().find(x => x.id === uid);
    if (!r && window.PLC && PLC.refreshRiders) { try { await PLC.refreshRiders(); } catch (_) {} r = RID().find(x => x.id === uid); }
    return r || null;
  }
  const avOf = r => { try { return window.avFor ? avFor(r) : (r.avatar || 'avatar/default.webp'); } catch (_) { return 'avatar/default.webp'; } };
  function openProfile(id) { try { typeof riderSheet === 'function' ? riderSheet(id) : window.riderSheet && window.riderSheet(id); } catch (_) {} }

  /* ---------- popups ---------- */
  function popup(o) {
    const w = document.createElement('div'); w.className = 'plcp' + (o.bottom ? ' bot' : ''); w.setAttribute('role', 'alertdialog');
    const top = o.who ? `<button class="wh" type="button" data-who><span class="av"><img src="${esc(avOf(o.who))}" alt=""><i>${WARN}</i></span><b>@${esc(o.who.handle || 'rider')}</b>${o.who.name && o.who.name !== o.who.handle ? `<small>${esc(o.who.name)}</small>` : ''}</button>` : `<div class="bd">${WARN}</div>`;
    w.innerHTML = `<div class="cd">${top}<div class="h">${esc(o.title)}</div><div class="t">${esc(o.text)}</div><div class="bs">
      ${o.call ? `<a class="p0" href="${o.test ? '#' : 'tel:999'}" data-call="999">${PHONE}Call 999 · Police</a><a class="p0 p0b" href="${o.test ? '#' : 'tel:998'}" data-call="998">${PHONE}Call 998 · Ambulance</a>` : ''}<button class="p1" type="button" data-1>${esc(o.b1)}</button>${o.b2 ? `<button class="p2" type="button" data-2>${esc(o.b2)}</button>` : ''}${o.b3 ? `<button class="p2" type="button" data-3>${esc(o.b3)}</button>` : ''}</div></div>`;
    document.body.appendChild(w); requestAnimationFrame(() => w.classList.add('on'));
    const x = () => { w.classList.remove('on'); setTimeout(() => w.remove(), 200); };
    w.querySelector('[data-1]').addEventListener('click', () => { x(); o.f1 && o.f1(); });
    w.querySelectorAll('[data-call]').forEach(cl => cl.addEventListener('click', e => { if (o.test) { e.preventDefault(); toast('Test: this would call ' + cl.dataset.call); } }));
    const b2 = w.querySelector('[data-2]'); if (b2) b2.addEventListener('click', () => { x(); o.f2 && o.f2(); });
    const b3 = w.querySelector('[data-3]'); if (b3) b3.addEventListener('click', () => { x(); o.f3 && o.f3(); });
    const wb = w.querySelector('[data-who]'); if (wb) wb.addEventListener('click', () => { x(); openProfile(o.who.id); });
    return w;
  }

  /* ---------- community: "Crash detected nearby" ---------- */
  function myPos() {
    const d = dbg(), R = d && d.R;
    if (R && R.on && R.here) return { lat: R.here[0], lng: R.here[1] };
    try { const p = JSON.parse(localStorage.getItem('pl:lastPos') || 'null'); if (p && Date.now() - p.t < 30 * 60000) return p; } catch (_) {}
    return null;
  }
  try { navigator.geolocation && navigator.permissions && navigator.permissions.query({ name: 'geolocation' }).then(p => {
    if (p.state !== 'granted') return;
    const save = () => navigator.geolocation.getCurrentPosition(q => { try { localStorage.setItem('pl:lastPos', JSON.stringify({ lat: q.coords.latitude, lng: q.coords.longitude, t: Date.now() })); } catch (_) {} }, () => {}, { maximumAge: 300000, timeout: 10000 });
    save(); setInterval(save, 5 * 60000);
  }).catch(() => {}); } catch (_) {}

  function seen() { try { return JSON.parse(localStorage.getItem('pl:crashSeen') || '[]'); } catch (_) { return []; } }
  /* fly the Live map to a crash and pin a pulsing red dot with a "Crash detected" bubble on it */
  let pin = null;
  function showOnMap(lat, lng, label, after, rider) {
    try { UI.closeAll && UI.closeAll(); } catch (_) {}
    const PM = window.PLMAP;
    try { PM && PM.recMin(); } catch (_) {}
    try { PM && PM.go('live'); } catch (_) {}
    let k = 0;
    const f = () => {
      let m = null, lib = null;
      try { m = PM && PM.live && PM.live.map; lib = PM && PM.lib; } catch (_) {}
      if (!m || !lib) { if (k++ < 40) setTimeout(f, 150); else after && after(); return; }
      if (pin) { try { pin.remove(); } catch (_) {} }
      const el = document.createElement('div'); el.className = 'plcpin';
      el.innerHTML = `<div class="bub">${rider ? `<img src="${esc(avOf(rider))}" alt="">` : ''}<div><b>${rider ? '@' + esc(rider.handle || 'rider') + ' crashed' : 'Crash detected'}</b><span>${esc(label || 'just now')}</span></div></div><i></i>`;
      el.addEventListener('click', e => { e.stopPropagation(); if (rider) openProfile(rider.id); else el.classList.toggle('min'); });
      pin = new lib.Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(m);
      try { PM.folStop(); } catch (_) {}
      const fly = d => m.flyTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), 16), offset: [0, -Math.round(m.getContainer().clientHeight * (after ? .17 : .06))], duration: d, essential: true });
      fly(1200);
      /* a freshly opened Live map runs its own first camera move: if that pulled the pin off screen, fly back */
      [1500, 3000].forEach(t => setTimeout(() => {
        try { if (!pin) return; const r = el.getBoundingClientRect(), c = m.getContainer().getBoundingClientRect();
          if (r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom) { PM.folStop(); fly(700); } } catch (_) {}
      }, t));
      setTimeout(() => after && after(), 900);
      clearTimeout(showOnMap.t); showOnMap.t = setTimeout(() => { try { pin && pin.remove(); } catch (_) {} pin = null; }, 30 * 60000);
    };
    setTimeout(f, 250);
  }
  let busy = false;
  async function poll() {
    const c = window.PL && PL.client; if (busy || !c || !PL.user || sos) return;
    const p = myPos(); if (!p) return;
    busy = true;
    try {
      const since = new Date(Date.now() - CFG.freshMin * 60000).toISOString();
      const { data } = await c.from('reports').select('id,lat,lng,by_user,created_at').eq('kind', 'crash').eq('status', 'live').gt('created_at', since).limit(50);
      const old = seen();
      for (const r of data || []) {
        if (old.includes(r.id) || r.by_user === PL.user.id) continue;
        const km = hav(p.lat, p.lng, r.lat, r.lng) / 1000;
        if (km > CFG.nearKm) continue;
        old.push(r.id); try { localStorage.setItem('pl:crashSeen', JSON.stringify(old.slice(-200))); } catch (_) {}
        vib([200, 100, 200]);
        const rd = await who(r.by_user);
        const dist = km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km';
        popup({ who: rd, title: 'Crash detected nearby',
          text: `${rd ? '@' + (rd.handle || 'A rider') : 'A rider'} just broadcast a crash ${dist} from you${' · ' + ago(r.created_at)}. If you are close and it is safe, check on them.`,
          b1: 'Show on map', f1: () => showOnMap(r.lat, r.lng, dist + ' away · ' + ago(r.created_at), null, rd),
          b2: rd ? 'View profile' : 'Close', f2: rd ? () => openProfile(rd.id) : null, b3: rd ? 'Close' : null });
        break;
      }
    } catch (_) {}
    busy = false;
  }
  setInterval(poll, 30000);
  if (window.PL && PL.ready && PL.ready.then) PL.ready.then(() => setTimeout(poll, 4000));

  /* ---------- test ---------- */
  /* Ali 12:09Z: the test button lives only on the Test sensors screen */
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#rSosT')) { e.stopPropagation(); open(true, { test: 1 }); } }, true);
  window.PLCrash = { test: () => open(true, { test: 1 }), cfg: CFG, _open: open, _close: close, _popup: popup, show: showOnMap, who, openProfile, _poll: poll };
  try { if (/[?&]sos=test\b/.test(location.search)) setTimeout(() => open(true, { test: 1 }), 1200); } catch (_) {}
})();

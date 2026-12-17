/* Pitlean sound effects (Ali 05:32Z Dec 16 picked from the sound board):
   save = 4A wrench clink, medal = 5B rising three, notif = I4A horn double beep (recorded, Dec 17 18:41Z), chat = M1A helmet intercom chime (recorded, Dec 17 18:21Z), intro = recorded 7C whoosh/click/ding file (Dec 17), pass = P1A real fly-by (recorded, Dec 17 18:21Z).
   Made in code with Web Audio (no files). Never plays during a ride. Mute: Settings > Sounds (localStorage pl:sfx = 'off'). */
(function () {
  let A = null;
  const ctx = () => { if (!A) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; A = new C(); } if (A.state === 'suspended') A.resume(); return A; };
  /* iOS only lets audio start after a tap: wake the context on the first touch */
  const unlock = () => { try { const c = ctx(); if (c) { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } } catch (_) {} };
  ['touchend', 'pointerup', 'keydown'].forEach(e => document.addEventListener(e, unlock, { once: true, passive: true, capture: true }));
  const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const tone = (c, f, t, d, o) => { o = o || {}; const os = c.createOscillator(), g = c.createGain(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t); if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + d); env(g, t, o.a || 0.005, d, o.v || 0.3); os.connect(g).connect(o.out || c.destination); os.start(t); os.stop(t + (o.a || 0.005) + d + 0.05); };
  const noise = (c, t, d, o) => { o = o || {}; const a = o.a || 0.005, n = Math.floor(c.sampleRate * (d + a + 0.05)), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.Q.value = o.q || 1; fl.frequency.setValueAtTime(o.f || 1200, t); if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + d); env(g, t, a, d, o.v || 0.3); s.connect(fl).connect(g).connect(o.out || c.destination); s.start(t); };
  /* short room echo (dry + convolver), built once */
  let RM = null;
  const room = c => { if (RM) return RM; const cv = c.createConvolver(), n = Math.floor(c.sampleRate * 2.6), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); } cv.buffer = b; const wet = c.createGain(); wet.gain.value = 0.45; const inp = c.createGain(); inp.connect(c.destination); inp.connect(cv).connect(wet).connect(c.destination); RM = inp; return RM; };
  /* recorded sounds (Ali 08:41Z Dec 17: no 8-bit synthesized sounds). Loaded once, decoded into Web Audio so they still play after the iOS tap unlock */
  const FILES = window.PL_SFX || {}, BUF = {};
  const load = name => { if (BUF[name]) return BUF[name]; const c = ctx(); if (!c || !FILES[name]) return null; BUF[name] = new Promise((ok, no) => { const r = atob(FILES[name]), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); c.decodeAudioData(a.buffer, ok, no); }).catch(() => { BUF[name] = null; return null; }); return BUF[name]; };
  const playFile = (c, t, name, v) => { const p = load(name); if (!p) return; p.then(b => { if (!b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v || 1; s.connect(g).connect(c.destination); s.start(Math.max(t, c.currentTime)); }); };
  /* fetch + decode early (after the first tap, when the context exists) so the sound is ready when the map opens */
  ['touchend', 'pointerup', 'keydown'].forEach(e => document.addEventListener(e, () => { try { Object.keys(FILES).forEach(load); } catch (_) {} }, { once: true, passive: true }));
  const SND = {
    save: (c, t) => [0, 0.11].forEach((d, i) => { tone(c, 2400 - i * 300, t + d, 0.25, { type: 'triangle', v: 0.12 }); tone(c, 3700 - i * 400, t + d, 0.18, { v: 0.06 }); }),
    medal: (c, t) => [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.07, 0.3, { type: 'triangle', v: 0.15 })),
    /* Ride invites + friend requests (Ali 18:41Z Dec 17 picked I4A): friendly horn double beep, ElevenLabs SFX. Same sound as the iPhone push (pl_inv.caf) */
    notif: (c, t) => playFile(c, t, 'inv', 0.9),
    /* 10C ending only (Ali 08:09Z): lens focus click-click + soft ding, with a short room echo. Plays as the red target locks onto your spot on the Live intro globe (Ali 08:40Z Dec 17) */
    /* Map opening (Ali 08:56Z Dec 17 picked 7C from the realistic sound board: whoosh, click, ding, made with ElevenLabs). Recorded file, not synthesized */
    intro: (c, t) => playFile(c, t, 'intro', 0.9),
    /* Going Visible on the map (Ali 14:17Z Dec 17): sonar ding, ElevenLabs SFX. Only the rider who switched hears it */
    visible: (c, t) => playFile(c, t, 'visible', 0.8),
    /* Passing another Visible rider (Ali 18:21Z Dec 17 picked P1A): a real sportbike fly-by, ElevenLabs SFX */
    pass: (c, t) => playFile(c, t, 'pass', 0.9),
    /* New chat message (Ali 18:21Z Dec 17 picked M1A): helmet intercom chime, ElevenLabs SFX. Same sound as the iPhone push (pl_msg.caf) */
    chat: (c, t) => playFile(c, t, 'msg', 0.9)
  };
  const riding = () => { try { const R = window.PLX && PLX.R; return !!(R && R.on); } catch (_) { return false; } };
  let last = 0;
  window.sfx = function (name) {
    try {
      const f = SND[name]; if (!f || sfx.off() || (riding() && name !== 'visible') || document.hidden) return; /* the Visible ding answers your own tap, so it also plays on the ride screen */
      const now = Date.now(); if (now - last < 250) return; last = now; /* never stack two sounds */
      const c = ctx(); if (!c || c.state !== 'running') return;
      f(c, c.currentTime + 0.02);
    } catch (_) {}
  };
  sfx.off = () => { try { return localStorage.getItem('pl:sfx') === 'off'; } catch (_) { return false; } };
  sfx.set = on => { try { on ? localStorage.removeItem('pl:sfx') : localStorage.setItem('pl:sfx', 'off'); } catch (_) {} };
})();

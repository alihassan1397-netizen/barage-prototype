/* Pitlean iPhone app only: the ride Live Activity in the Dynamic Island and on the Lock Screen (Ali, Dec 17, Option A
   "Race dash": speed, lean, km, ride time, max lean, G, with Open ride / End ride buttons).
   While a ride is on, this hands the app the live numbers once a second; the app draws them (ios/PitleanWidgets) and keeps
   speed and km going itself while the phone is locked. Sensor tests don't show it; demo rides do (not kept on the Lock Screen afterwards). Nothing runs in a browser. */
(function () {
  'use strict';
  /* TEMP (Ali 11:58Z Dec 17): the island never starts on his phone and the page never asked for it. Record once per launch
     what this script sees, and the ride state the first time a ride is on, so the broken step shows up in public.app_diag. */
  const dlog = d => { try { const go = () => window.PL && PL.client && PL.client.from('app_diag').insert({ d: { kind: 'liveact-dbg', ua: (navigator.userAgent.match(/PitleanApp\/([\w.]+)/) || [])[1] || 'web', ...d } }).then(() => {}, () => {}); if (window.PL && PL.ready && PL.ready.then) PL.ready.then(() => setTimeout(go, 3000)); else setTimeout(go, 5000); } catch (_) {} };
  if (/PitleanApp/.test(navigator.userAgent)) dlog({ at: 'load', pln: typeof window.__PLN, native: !!(window.__PLN && window.__PLN.native), wk: !!(window.webkit && webkit.messageHandlers && webkit.messageHandlers.pl) });
  const N = window.__PLN; if (!N || !N.native) return;
  const X = () => window.PLX || {};
  const post = m => { try { webkit.messageHandlers.pl.postMessage(m); } catch (_) {} };
  let on = false, last = null;
  const nums = R => ({
    spd: Math.max(0, (R.speed || 0) * 3.6),
    lean: R.still ? 0 : (R.lean || 0),
    max: Math.max(R.maxL || 0, R.maxR || 0),
    km: (R.dist || 0) / 1000,
    g: Math.round((R.gs || 0) * 10) / 10
  });
  function tick() {
    let R = null; try { R = X().R; } catch (_) {}
    /* demo rides show it too (Ali tests at his desk with the demo ride, Dec 17); sensor tests don't */
    const live = !!(R && R.on && !R.test);
    if (R && R.on && !tick.seen) { tick.seen = 1; dlog({ at: 'ride', on: !!R.on, demo: !!R.demo, test: !!R.test, plx: typeof window.PLX }); }
    if (live) {
      let idle = 0; try { idle = X().rideIdleNow ? X().rideIdleNow() : 0; } catch (_) {}
      last = { keep: R.demo ? 0 : 1, demo: R.demo ? 1 : 0, ...nums(R), idle };
      post({ t: 'activity', op: on ? 'update' : 'start', t0: R.t0 || Date.now(), ...last });
      /* TEMP (Ali 10:54Z Dec 17, island blank on 0.2.6): record that the page did ask the app to start it */
      if (!on) { try { const ver = (navigator.userAgent.match(/PitleanApp\/([\w.]+)/) || [])[1] || '?'; PL.client && PL.client.from('app_diag').insert({ d: { kind: 'liveact-js', ver, op: 'start', demo: !!R.demo, hasAct: typeof N.actStatus } }).then(() => {}, () => {}); } catch (_) {} }
      on = true;
    } else if (on) {
      on = false; told = 0; logged = 0;
      /* sensor tests never reach here (not live); a ride that ended is kept on the Lock Screen as a summary */
      post({ t: 'activity', op: 'end', ...(last || {}), idle: 0 });
    }
  }
  /* taps on the Live Activity: open the ride screen; "End ride" also points at the slide-to-stop (never ends a ride by itself) */
  N.onOpen = what => {
    const P = X(); let R = null; try { R = P.R; } catch (_) {}
    if (!R || !R.on) return;
    try { if (R.min && P.recRestore) P.recRestore(); } catch (_) {}
    if (what === 'end') {
      const rec = document.getElementById('rec');
      setTimeout(() => {
        if (rec && !rec.classList.contains('stopon')) { rec.classList.add('stopon'); setTimeout(() => rec.classList.remove('stopon'), 5000); }
        try { (P.toast || window.toast)('Slide left to end your ride'); } catch (_) {}
      }, 400);
    }
  };
  /* the app says how starting the Live Activity went (0.2.7+). Ali 10:40Z Dec 17: the island stayed blank and nothing said why.
     Say what's wrong in plain words, and keep one record per ride (public.app_diag) so it can be fixed. */
  let told = 0, logged = 0;
  N.actStatus = d => {
    try { N.act = d; } catch (_) {}
    if (!logged) {
      logged = 1;
      const ver = (navigator.userAgent.match(/PitleanApp\/([\w.]+)/) || [])[1] || '?';
      try { PL.client && PL.client.from('app_diag').insert({ d: { kind: 'liveact', ...d, ver } }).then(() => {}, () => {}); } catch (_) {}
    }
    if (d && !d.ok && !told) {
      told = 1;
      const t = X().toast || window.toast;
      try { t && t(!d.en ? 'Turn on Live Activities for Pitlean in Settings to see your ride in the Dynamic Island' : 'Dynamic Island could not start: ' + String(d.err || 'unknown').slice(0, 80)); } catch (_) {}
    }
  };
  const start = () => {
    setInterval(tick, 1000);
    while (N._act && N._act.length) N.onOpen(N._act.shift());
  };
  if (window.PL && PL.ready && PL.ready.then) PL.ready.then(() => setTimeout(start, 800), start); else setTimeout(start, 1500);
})();

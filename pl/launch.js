/* Launch screen (Ali, Dec 18; Dec 19 fixes).
   - Phones: one of Ali's 2 s launch clips plays (pl/launch/v/); first run before sign-up is always 07 Lean Angle,
     after that a different clip every launch.
   - Under it, until the app is ready: the loading cover (#plBoot) with a small logo and a funny line.
   - Still loading after 2 s: "Trying to connect…" near the bottom. Not in the iPhone app, which opens offline.
   Runs right after #plBoot in <body>, before the app's own scripts. PLLaunch.done(cover) fades the cover out. */
(function () {
  var d = document, de = d.documentElement, cover = d.getElementById('plBoot');
  if (!cover) return;
  var ls = function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } };
  var phone = matchMedia('(pointer:coarse)').matches;
  var nativeApp = de.classList.contains('pl-native') || /PitleanApp\//.test(navigator.userAgent);
  var hand = /[?&]hand=/.test(location.search);
  var signedIn = !!ls('pl:user');
  var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  /* TEMP launch check (Ali 08:59Z Dec 19 "startup animation still not fixed" on the iPhone): every step of the launch
     clip is written down and saved once to public.app_diag {kind:'launch'} after sign-in, so the broken step shows. */
  var T0 = Date.now(), diag = { kind: 'launch', ver: (navigator.userAgent.match(/PitleanApp\/([\w.]+)/) || [])[1] || 'web', js: 4, steps: [] };
  var dg = function (k, v) { try { diag.steps.push([Date.now() - T0, k, v == null ? 1 : v]); } catch (_) {} };
  var dgSent = false, dgSend = function () {
    if (dgSent) return; dgSent = true;
    var go = function () { try { window.PL && PL.client && PL.client.from('app_diag').insert({ d: diag }).then(function () {}, function () {}); } catch (_) {} };
    if (window.PL && PL.ready && PL.ready.then) PL.ready.then(function () { setTimeout(go, 1500); }); else setTimeout(go, 3000);
  };
  setTimeout(dgSend, 9000);
  dg('env', { phone: phone, native: nativeApp, hand: hand, signedIn: !!ls('pl:user'), reduce: reduce, caches: typeof caches !== 'undefined', vis: d.visibilityState, w: innerWidth, h: innerHeight });

  /* ---------- loading cover: logo + funny lines ---------- */
  var LINES = ['Warming up the tyres…', 'Wiping bugs off the visor…', 'Kicking the side stand up…', 'Checking the chain…',
    'Finding first gear…', 'Polishing the tank…', 'Adjusting the mirrors…', 'Topping up the tank…', 'Zipping up the jacket…',
    'Buckling the helmet…', 'Counting the corners…', 'Loading the street map…'];
  var st = d.createElement('style');
  st.textContent =
    '#plBoot.pll{transition:opacity .28s ease}#plBoot.pll.out{opacity:0;pointer-events:none}' +
    '#plBoot .pllw{display:flex;flex-direction:column;align-items:center;gap:18px}' +
    '#plBoot .pllg{position:relative;width:64px;height:64px}#plBoot .pllg i,#plLa .plli i{position:absolute;inset:0;background:center/100% 100% no-repeat;transform-origin:49.9% 48.44%}#plBoot .pllg svg,#plLa .plli svg{position:absolute;inset:0;width:100%;height:100%}' +
    '#plBoot .pllt{font:600 14px Inter,system-ui,sans-serif;color:#8d8d96;letter-spacing:.01em;min-height:20px;transition:opacity .25s}' +
    '#plBoot .bar{width:120px;margin:0}#plBoot .pllc{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 42px);text-align:center;' +
    'font:600 13px Inter,system-ui,sans-serif;color:#8d8d96;opacity:0;transition:opacity .4s}#plBoot .pllc.on{opacity:1}' +
    '#plBoot .pllc b{display:inline-block;width:6px;height:6px;border-radius:50%;background:#e81824;margin-right:8px;vertical-align:1px;animation:pllp 1s ease-in-out infinite}' +
    '@keyframes pllp{50%{opacity:.25}}' +
    '#plLa{position:fixed;inset:0;z-index:460;background:transparent;pointer-events:none;transition:opacity .28s ease}#plLa.on{background:#000;pointer-events:auto}#plLa.out{opacity:0;pointer-events:none}' +
    '#plLa video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.01}#plLa.on video{opacity:1}' +
    /* Ali 06:54Z Dec 19: one animation only. While a clip is coming, the cover shows no logo; when the clip ends its last
       frame stays and the funny line + loading bar sit below the logo in it, until the app is ready */
    '#plBoot.pl-clip .pllw{visibility:hidden}' +
    '#plLa .plle{position:absolute;left:0;right:0;top:63%;display:flex;flex-direction:column;align-items:center;gap:16px;opacity:0;transition:opacity .3s ease}#plLa .plle.on{opacity:1}' +
    '#plLa .pllt{font:600 14px Inter,system-ui,sans-serif;color:#8d8d96;letter-spacing:.01em;min-height:20px;transition:opacity .25s}#plLa .bar{width:120px;margin:0}';
  d.head.appendChild(st);
  var img = function (n) { return 'pl/launch/' + n + '.webp?v=1'; };
  var CIRC = '<svg viewBox="0 0 1024 1024"><circle cx="511" cy="496" r="338" fill="none" stroke="#fff" stroke-width="17" pathLength="360"/></svg>';
  /* the logo as layers: smooth ring (svg), hand (with a black backing that hides the ring under it), two red arrows */
  var logo = function (box, trails) {
    var add = function (cls, html, bg) { var e = d.createElement('i'); e.className = cls; if (html) e.innerHTML = html; if (bg) e.style.backgroundImage = 'url(' + img(bg) + ')'; box.appendChild(e); return e; };
    if (trails) { add('pl-tr', CIRC); add('pl-tr', CIRC); } else add('pl-ring', CIRC);
    add('pl-hand', 0, 'hand'); add('pl-aA', 0, 'arrowA'); add('pl-aB', 0, 'arrowB');
    return box;
  };
  cover.classList.add('pll');
  var inner = cover.firstElementChild, bar = cover.querySelector('.bar'), txt = cover.querySelector('#ldT');
  if (inner && !hand) {
    inner.classList.add('pllw');
    var b = inner.querySelector('b'); if (b) b.remove();
    var lg = d.createElement('div'); lg.className = 'pllg'; inner.insertBefore(logo(lg), inner.firstChild);
    if (txt) { txt.className = 'pllt'; txt.textContent = LINES[Math.floor(Math.random() * LINES.length)]; }
    if (bar) inner.appendChild(bar);
  }
  var li = 0, rot = setInterval(function () {
    if (!cover.isConnected || !txt || /Could not/.test(txt.textContent)) return clearInterval(rot);
    txt.style.opacity = 0;
    setTimeout(function () { li = (li + 1 + Math.floor(Math.random() * (LINES.length - 1))) % LINES.length; txt.textContent = LINES[li]; txt.style.opacity = 1; }, 250);
  }, 1600);
  if (!nativeApp && !hand) {
    var cn = d.createElement('div'); cn.className = 'pllc'; cover.appendChild(cn);
    var conn = function () { cn.innerHTML = '<b></b>' + (navigator.onLine === false ? 'No internet · trying to connect…' : 'Trying to connect…'); };
    setTimeout(function () { if (cover.isConnected && !cover.classList.contains('out')) { conn(); cn.classList.add('on'); } }, 2000);
    addEventListener('offline', function () { if (cn.classList.contains('on')) conn(); });
    addEventListener('online', function () { if (cn.classList.contains('on')) conn(); });
  }

  /* the launch clip is "over" once it has played, was skipped, or never applies (computer, ?hand=, reduced motion).
     The app keeps its loading cover up until then, so the Live map opens the moment the clip ends (index.html lvIntro). */
  var over = true, waiters = [], heldDone = null;
  var setOver = function (v) { over = v; if (v) { var w = waiters; waiters = []; w.forEach(function (f) { try { f(); } catch (_) {} }); } };
  window.PLLaunch = {
    done: function (el) {
      el = el || cover; clearInterval(rot);
      dg('done', { el: el === cover ? 'cover' : '?', held: !!heldDone });
      if (el === cover && heldDone) { var bi = d.getElementById('ldI'); if (bi) bi.style.width = '100%'; heldDone(); }
      el.classList.add('out'); setTimeout(function () { el.remove(); }, 320);
    },
    over: function () { return over; },
    whenOver: function (f) { if (over) f(); else waiters.push(f); }
  };

  /* ---------- launch video (Ali 06:42Z Dec 18: his 9 clips, 2 s each, 1080x2340) ----------
     First run with nobody signed up: 07 Lean Angle. Every later launch: a different clip each time (never the last one).
     The clip plays over everything (sign-up screen included), then fades to the Live map, which loaded underneath.
     Ali 06:11Z Dec 19 ("uploaded 9 and I've seen none"): the clip was dropped whenever it had not started within 1.5 s,
     which on a phone (941 KB page still parsing, clip coming from the network) was nearly always. Now:
     - all 9 clips are kept on the phone in their own cache (pl-launch) after the first launch, so they start at once;
     - the clip gets up to 4 s to start; until then the loading cover (logo + funny line) shows, not a black screen;
     - coming back to the app after 5 minutes or more away counts as opening it again: a clip plays and it goes to
       the Live map (never during a ride). */
  if (!phone || hand || reduce) return;
  cover.classList.add('pl-clip');
  var CLIPS = ['02-twin-apex', '03-redline', '04-lights-out', '05-flyby', '06-night-route', '07-lean-angle', '08-pinstripe', '09-brake-disc', '10-ignition'];
  var url = function (n) { return 'pl/launch/v/' + n + '.mp4?v=1'; };
  var set = function (k, v) { try { localStorage.setItem(k, v); } catch (_) {} };
  var CACHE = 'pl-launch';
  var hasCaches = typeof caches !== 'undefined' && location.protocol !== 'file:';
  var pickOther = function (not) { var c = CLIPS.filter(function (n) { return n !== not; }); return c[Math.floor(Math.random() * c.length)]; };
  var choose = function () {
    var last = ls('pl:launchClip'), firstRun = !signedIn && !last, nx = ls('pl:launchNext');
    var clip = firstRun ? '07-lean-angle' : (nx && nx !== last && CLIPS.indexOf(nx) >= 0 ? nx : pickOther(last));
    set('pl:launchClip', clip); set('pl:launchNext', pickOther(clip));
    return clip;
  };
  /* the clip as a blob: the phone's saved copy if there is one, else the network (and saved for next time) */
  var getClip = function (n) {
    var u = url(n);
    var net = function () {
      dg('net');
      return fetch(u).then(function (r) {
        dg('netres', { st: r.status, ct: r.headers.get('content-type') });
        if (!r.ok) throw 0;
        if (hasCaches) { var c = r.clone(); caches.open(CACHE).then(function (k) { return k.put(u, c); }).catch(function () {}); }
        return r.blob();
      });
    };
    if (!hasCaches) return net();
    return caches.open(CACHE).then(function (k) { return k.match(u); }).then(function (hit) { dg(hit ? 'cachehit' : 'cachemiss'); return hit ? hit.blob() : net(); }, function (e) { dg('cacheerr', String(e)); return net(); });
  };
  /* keep all 9 on the phone (3.3 MB, once), quietly, after the app has settled */
  var keepAll = function () {
    if (!hasCaches) return;
    caches.open(CACHE).then(function (k) {
      var i = 0, step = function () {
        if (i >= CLIPS.length) return;
        var u = url(CLIPS[i++]);
        k.match(u).then(function (hit) { if (!hit) return fetch(u).then(function (r) { if (r.ok) return k.put(u, r); }); })
          .catch(function () {}).then(function () { setTimeout(step, 200); });
      };
      step();
    }).catch(function () {});
  };

  var playing = null;
  /* hold: the launch itself. The clip's last frame stays with the funny line + bar under the logo until the app is ready */
  var play = function (clip, hold) {
    if (playing) return;
    setOver(false);
    var la = d.createElement('div'); la.id = 'plLa'; la.setAttribute('aria-hidden', 'true');
    var v = d.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto';
    la.appendChild(v); d.body.appendChild(la);
    var gone = false, started = false, held = false, timers = [];
    var finish = function (why) {
      if (gone) return; gone = true; playing = null; heldDone = null;
      dg('finish', { why: typeof why === 'string' ? why : (why && why.type) || '?', started: started, held: held });
      timers.forEach(clearTimeout);
      /* no clip at all: the loading cover shows its logo after all */
      if (!started) cover.classList.remove('pl-clip');
      la.classList.add('out');
      setTimeout(function () { la.remove(); if (v.src) try { URL.revokeObjectURL(v.src); } catch (_) {} }, 300);
      setOver(true);
    };
    var ended = function () {
      if (gone || held) return;
      if (!hold || !cover.isConnected || cover.classList.contains('out')) return finish();
      held = true; dg('held'); timers.forEach(clearTimeout); try { v.pause(); } catch (_) {}
      var box = d.createElement('div'); box.className = 'plle';
      var t = cover.querySelector('#ldT'), b = cover.querySelector('.bar');
      if (t) box.appendChild(t);
      if (b) { box.appendChild(b); var i = b.querySelector('i'); if (i) { i.style.transition = 'width 5s cubic-bezier(.2,.7,.3,1)'; requestAnimationFrame(function () { i.style.width = '92%'; }); } }
      la.appendChild(box); requestAnimationFrame(function () { box.classList.add('on'); });
      heldDone = finish; playing = null;
      setOver(true);
    };
    playing = finish;
    v.onended = ended; v.onerror = function () { dg('verr', v.error ? v.error.code + ' ' + (v.error.message || '') : '?'); finish('verr'); };
    ['loadedmetadata', 'canplay', 'stalled', 'suspend', 'waiting'].forEach(function (e) { v.addEventListener(e, function () { dg(e); }, { once: true }); });
    dg('play', { clip: clip, hold: !!hold });
    /* never hold the phone on the clip: no clip in 4 s -> skip it; a clip that started ends by itself (2 s), 3.4 s at most */
    timers.push(setTimeout(function () { if (!started) finish('nostart4s'); }, 4000));
    v.addEventListener('playing', function () {
      if (started) return; started = true; dg('playing'); la.classList.add('on');
      timers.push(setTimeout(ended, 3400));
    });
    getClip(clip).then(function (b) {
      dg('blob', { n: b && b.size, t: b && b.type, gone: gone });
      if (gone) return;
      /* Safari won't play a blob without a video type (the saved copy can come back typeless) */
      if (b && b.type !== 'video/mp4') b = new Blob([b], { type: 'video/mp4' });
      v.src = URL.createObjectURL(b);
      var p = v.play(); if (p && p.then) p.then(function () { dg('playok'); }, function (e) { dg('playrej', (e && e.name) + ' ' + (e && e.message)); finish('playrej'); });
    }).catch(function (e) { dg('getfail', String(e)); finish('getfail'); });
  };

  play(choose(), signedIn);   /* not signed in: the sign-up screen is under the clip, never hold over it */
  setTimeout(keepAll, 6000);

  /* back after 5+ minutes away = a new launch (the iPhone keeps the app alive in the background, so a real
     restart is rare): clip + Live map. Not during a ride, and not with the sign-up screen up. */
  var hiddenAt = 0;
  d.addEventListener('visibilitychange', function () {
    if (d.hidden) { hiddenAt = Date.now(); if (playing && !heldDone) playing(); return; }
    var away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
    if (away < 5 * 60 * 1000) return;
    var X = window.PLX, riding = d.body.classList.contains('recup');
    try { if (X && X.R && X.R.on) riding = true; } catch (_) {}
    if (riding) return;
    play(choose());
    try { if (X && X.VIEW !== 'live') X.go('live'); } catch (_) {}
  });
})();

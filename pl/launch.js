/* Launch screen (Ali, Dec 18).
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
    '#plLa{position:fixed;inset:0;z-index:460;background:#000;transition:opacity .28s ease}#plLa.out{opacity:0;pointer-events:none}' +
    '#plLa video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0}#plLa.on video{opacity:1}';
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

  window.PLLaunch = {
    done: function (el) {
      el = el || cover; clearInterval(rot);
      el.classList.add('out'); setTimeout(function () { el.remove(); }, 320);
    }
  };

  /* ---------- launch video (Ali 06:42Z Dec 18: his 9 clips, 2 s each, 1080x2340) ----------
     First run with nobody signed up: 07 Lean Angle. Every later launch: a different clip each time (never the last one).
     The clip plays over everything (sign-up screen included), then fades to whatever is ready underneath: the app,
     the sign-up screen, or the loading cover with its funny lines. Loaded as a blob through fetch, so the service
     worker's saved copy plays offline (Safari won't play a cached mp4 through a service worker without range replies).
     The next launch's clip is fetched quietly a few seconds after start, so it is already on the phone. */
  if (!phone || hand || reduce) return;
  var CLIPS = ['02-twin-apex', '03-redline', '04-lights-out', '05-flyby', '06-night-route', '07-lean-angle', '08-pinstripe', '09-brake-disc', '10-ignition'];
  var url = function (n) { return 'pl/launch/v/' + n + '.mp4?v=1'; };
  var set = function (k, v) { try { localStorage.setItem(k, v); } catch (_) {} };
  var last = ls('pl:launchClip'), firstRun = !signedIn && !last;
  var pickOther = function (not) { var c = CLIPS.filter(function (n) { return n !== not; }); return c[Math.floor(Math.random() * c.length)]; };
  var clip = firstRun ? '07-lean-angle' : (ls('pl:launchNext') && ls('pl:launchNext') !== last ? ls('pl:launchNext') : pickOther(last));
  set('pl:launchClip', clip);
  var next = pickOther(clip); set('pl:launchNext', next);

  var la = d.createElement('div'); la.id = 'plLa'; la.setAttribute('aria-hidden', 'true');
  var v = d.createElement('video');
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto';
  la.appendChild(v); d.body.appendChild(la);
  var gone = false, finish = function () {
    if (gone) return; gone = true;
    la.classList.add('out'); setTimeout(function () { la.remove(); if (v.src) try { URL.revokeObjectURL(v.src); } catch (_) {} }, 300);
  };
  v.onended = finish; v.onerror = finish;
  var started = false;
  /* never hold the phone on a black screen: no clip in 1.5 s -> skip it; any clip gone after 4 s */
  setTimeout(function () { if (!started) finish(); }, 1500); setTimeout(finish, 4000);
  fetch(url(clip)).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
    if (gone) return;
    v.src = URL.createObjectURL(b);
    var p = v.play(); if (p && p.catch) p.catch(finish);
  }).catch(finish);
  v.addEventListener('playing', function () { started = true; la.classList.add('on'); });
  setTimeout(function () { try { fetch(url(next)).catch(function () {}); } catch (_) {} }, 6000);
})();

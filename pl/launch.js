/* Launch screen (Ali, Dec 18).
   - Not signed in on a phone: the logo animation plays once (red arrows spin counter-clockwise and draw the ring, the
     hand fades up), then lifts away to the sign-up screen. Picked version "D3" (previews/launch/ccw/D3-final.mp4).
   - Signed in: no animation, just the loading cover (#plBoot) with a small logo and a funny line until the app is ready.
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
    '#plLa{position:fixed;inset:0;z-index:460;background:#050506;display:grid;place-items:center}' +
    '#plLa .plli{position:relative;width:200px;height:200px}';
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

  /* ---------- logo animation, only when nobody is signed in ---------- */
  if (signedIn || !phone || hand || reduce || !Element.prototype.animate) return;
  var la = d.createElement('div'); la.id = 'plLa'; la.setAttribute('aria-hidden', 'true');
  var box = logo(Object.assign(d.createElement('div'), { className: 'plli' }), true);
  box.style.opacity = 0; la.appendChild(box); d.body.appendChild(la);
  var q = function (sel) { return box.querySelectorAll(sel); };
  var trails = q('.pl-tr'), handEl = q('.pl-hand')[0], arrows = [q('.pl-aA')[0], q('.pl-aB')[0]];
  var A = function (el, kf, o) { var x = { fill: 'both', easing: 'cubic-bezier(.22,1,.36,1)' }; for (var k in o) x[k] = o[k]; return el.animate(kf, x); };
  var finish = function () { la.remove(); };
  /* D4 (Ali 06:15Z Dec 18): the two arrows spin counter-clockwise and draw one smooth circle right behind them;
     when it closes the hand appears, then the screen lifts away. Arrow rest angles 231.7 and 51.7 deg (screen). */
  var play = function () {
    box.style.opacity = '';
    var E = 'cubic-bezier(.45,0,.2,1)', T = 760, base = [231.7, 51.7], OUT = T + 380;
    arrows.forEach(function (a, i) {
      A(a, [{ transform: 'rotate(180deg)', opacity: 0 }, { transform: 'rotate(170deg)', opacity: 1, offset: .05 }, { transform: 'rotate(0deg)', opacity: 1 }], { duration: T, easing: E });
      A(trails[i], [{ transform: 'rotate(' + (base[i] + 180) + 'deg)' }, { transform: 'rotate(' + base[i] + 'deg)' }], { duration: T, easing: E });
      A(trails[i].querySelector('circle'), [{ strokeDasharray: '0 360' }, { strokeDasharray: '180 360' }], { duration: T, easing: E });
    });
    A(handEl, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { delay: T - 20, duration: 260 });
    A(box, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }], { delay: OUT, duration: 250, easing: 'ease-in', fill: 'forwards' });
    A(la, [{ opacity: 1 }, { opacity: 0 }], { delay: OUT, duration: 250, easing: 'ease-in', fill: 'forwards' }).onfinish = finish;
  };
  /* wait for the three pictures (cap 700 ms) so the animation never starts half drawn */
  var imgs = ['hand', 'arrowA', 'arrowB'].map(function (n) { var im = new Image(); im.src = img(n); return im.decode ? im.decode().catch(function () {}) : Promise.resolve(); });
  var started = false, go = function () { if (!started) { started = true; play(); } };
  Promise.all(imgs).then(go); setTimeout(go, 700);
  setTimeout(finish, 4000); // never leave it on screen
})();

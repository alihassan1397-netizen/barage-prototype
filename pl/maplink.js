/* Press and hold a Google Maps / Waze / Apple Maps option to copy that app's link to the place (Ali 13:59Z Dec 17).
   Works on every "open in maps" menu (petrol, places, landmarks, Bored pins, places search rows) because it listens on the
   document for any link to those three apps. A short tap still opens the app as before.
   After ~0.5 s the row lights up ("Release to copy"); the copy happens on release, because iPhone only allows the clipboard
   inside a real touch / click, not from a timer. The click that follows the hold is swallowed so the app does not open. */
(function () {
  'use strict';
  const HOLD = 480, MOVE = 10;
  const APPS = [
    [/google\.[^/]+\/maps/i, 'Google Maps', (ll, q) => 'https://www.google.com/maps/search/?api=1&query=' + ll],
    [/waze\.com\//i, 'Waze', (ll) => 'https://waze.com/ul?ll=' + ll + '&navigate=yes'],
    [/maps\.apple\.com\//i, 'Apple Maps', (ll, q) => 'https://maps.apple.com/?ll=' + ll + (q ? '&q=' + encodeURIComponent(q) : '')]
  ];
  const st = document.createElement('style');
  st.textContent = 'a.mlk,a[href*="google.com/maps"],a[href*="waze.com/ul"],a[href*="maps.apple.com"]{-webkit-touch-callout:none!important;-webkit-user-select:none;user-select:none}' +
    'a.mlk.hold{background:rgba(255,255,255,.14)!important;transition:background .15s}' +
    'a.mlk.hold::after{content:"Release to copy";margin-left:auto;font-size:11px;font-weight:600;color:var(--mut,#aaa)}' +
    'a.mlk.hold em{display:none}';
  document.head.appendChild(st);

  function info(a) {
    const h = a.getAttribute('href') || '';
    const app = APPS.find(x => x[0].test(h)); if (!app) return null;
    const m = h.match(/(?:destination|ll|daddr|query)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i); if (!m) return null;
    const nm = (a.closest('.tmenu') && a.closest('.tmenu').querySelector('.tmh b')) || null;
    const q = nm ? nm.textContent.trim() : '';
    return { name: app[1], url: app[2](m[1] + ',' + m[2], q), q };
  }
  function copy(t, done) {
    const fb = () => { try { window.fallbackCopy ? fallbackCopy(t) : (function () { const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; document.body.append(x); x.select(); document.execCommand('copy'); x.remove(); })(); } catch (_) {} done(); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, fb); return; } } catch (_) {}
    fb();
  }

  let cur = null; // {a, x, y, t, armed, timer}
  function reset() { if (!cur) return; clearTimeout(cur.timer); cur.a.classList.remove('hold'); cur = null; }
  let eatUntil = 0, eatEl = null;

  document.addEventListener('touchstart', e => {
    const a = e.target.closest && e.target.closest('a[href]'); reset(); if (!a || e.touches.length > 1) return;
    if (!info(a)) return;
    a.classList.add('mlk');
    const p = e.touches[0];
    cur = { a, x: p.clientX, y: p.clientY, armed: false };
    cur.timer = setTimeout(() => { if (!cur) return; cur.armed = true; a.classList.add('hold'); try { window.plHaptic && plHaptic('tick'); } catch (_) {} }, HOLD);
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', e => {
    if (!cur) return; const p = e.touches[0];
    if (Math.abs(p.clientX - cur.x) > MOVE || Math.abs(p.clientY - cur.y) > MOVE) reset();
  }, { capture: true, passive: true });
  document.addEventListener('touchcancel', reset, { capture: true, passive: true });
  document.addEventListener('touchend', e => {
    if (!cur) return; const c = cur; clearTimeout(c.timer); cur = null;
    if (!c.armed) { c.a.classList.remove('hold'); return; }
    e.preventDefault(); e.stopPropagation(); // no click, the app does not open
    eatUntil = performance.now() + 800; eatEl = c.a;
    const i = info(c.a);
    copy(i.url, () => {
      try { window.plHaptic && plHaptic('medium'); } catch (_) {}
      try { window.toast && toast(i.name + ' link copied'); } catch (_) {}
    });
    setTimeout(() => c.a.classList.remove('hold'), 260);
  }, { capture: true, passive: false });
  document.addEventListener('click', e => {
    if (!eatEl || performance.now() > eatUntil) return;
    const a = e.target.closest && e.target.closest('a[href]'); if (a !== eatEl) return;
    e.preventDefault(); e.stopPropagation(); eatEl = null;
  }, true);
  /* stop the long-press link preview / menu on these links */
  document.addEventListener('contextmenu', e => { const a = e.target.closest && e.target.closest('a.mlk'); if (a) e.preventDefault(); }, true);

  /* mouse (computer website): hold the button down the same way */
  document.addEventListener('mousedown', e => {
    if (e.button !== 0 || cur) return; const a = e.target.closest && e.target.closest('a[href]'); if (!a || !info(a)) return;
    a.classList.add('mlk'); const c = { a, x: e.clientX, y: e.clientY, armed: false, mouse: true }; cur = c;
    c.timer = setTimeout(() => { if (cur !== c) return; c.armed = true; a.classList.add('hold'); }, HOLD);
  }, true);
  document.addEventListener('mouseup', e => {
    if (!cur || !cur.mouse) return; const c = cur; clearTimeout(c.timer); cur = null;
    if (!c.armed) { c.a.classList.remove('hold'); return; }
    eatUntil = performance.now() + 800; eatEl = c.a; const i = info(c.a);
    copy(i.url, () => { try { window.toast && toast(i.name + ' link copied'); } catch (_) {} });
    setTimeout(() => c.a.classList.remove('hold'), 260);
  }, true);
})();

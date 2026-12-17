/* Ride screen Ghost / Visible slider (Ali 11:55Z Dec 16): sits right above STOP, same look as STOP and REPORT
   (dark frame, inner knob). The knob rests at the bottom = Ghost. Drag it up = Visible (everyone on Pitlean sees you);
   drag it back down = Ghost. Normal ride screen: inside the mini map, right edge (Ali 11:59Z). Replaces the small Ghost/Visible button at the top right of the ride map. */
(function () {
  'use strict';
  const GH = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c-4.4 0-7.5 3.4-7.5 7.8v10.4c0 .7.8 1 1.3.6l1.6-1.3 1.6 1.3c.3.3.8.3 1.1 0L12 20l1.9 1.3c.3.3.8.3 1.1 0l1.6-1.3 1.6 1.3c.5.4 1.3.1 1.3-.6V10.3c0-4.4-3.1-7.8-7.5-7.8zM9.3 11.6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5.4 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const on = () => { try { return typeof gvsOn === 'function' ? gvsOn() : false; } catch (_) { return false; } };
  const set = v => { try { if (typeof gvsSet === 'function') gvsSet(v); } catch (_) {} };
  const st = document.createElement('style');
  st.textContent = `
  .plgv{position:absolute;display:none;z-index:60;padding:3px;border-radius:22px;background:rgba(20,8,10,.94);border:1px solid rgba(255,255,255,.28);
    touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;transition:opacity .6s ease,border-color .25s}
  .plgv.on{border-color:rgba(31,174,85,.7)}
  .plgv.sdim{opacity:.3}
  .plgv .tr{position:absolute;left:3px;right:3px;top:3px;bottom:3px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:9px;gap:3px;
    color:rgba(255,255,255,.38);font:700 10px/1 var(--sans,-apple-system,system-ui,sans-serif);pointer-events:none;transition:opacity .2s}
  .plgv .tr svg{width:16px;height:16px}
  .plgv .tr .ar{width:10px;height:10px;border-left:2px solid currentColor;border-top:2px solid currentColor;transform:rotate(45deg);margin-top:4px}
  .plgv.on .tr{justify-content:flex-end;padding:0 0 9px}
  .plgv.on .tr .ar{transform:rotate(225deg);margin:0 0 4px;order:-1}
  .plgv .kn{position:absolute;left:3px;right:3px;bottom:3px;border-radius:19px;background:#3b3e46;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
    transition:transform .34s cubic-bezier(.3,1.3,.5,1),background .25s;will-change:transform}
  .plgv.drag .kn{transition:background .25s}
  .plgv.on .kn{background:#1fae55}
  .plgv .kn svg{width:24px;height:24px}
  .plgv .kn em{font:800 11px/1 var(--sans,-apple-system,system-ui,sans-serif);font-style:normal}
  #rec .rgvb,#rec .rgv{display:none!important}
  .plgv.sm .kn em{display:none}.plgv.sm .kn svg{width:22px;height:22px}.plgv.sm .tr{padding-top:6px}.plgv.sm.on .tr{padding:0 0 6px}.plgv.sm .tr svg{width:14px;height:14px}.plgv.sm .tr .ar{width:8px;height:8px}`;
  document.head.appendChild(st);

  let el = null, kn = null, tr = null, travel = 0, drag = null;
  function paint(y) {
    const v = on();
    el.classList.toggle('on', v);
    el.setAttribute('aria-checked', String(v));
    el.setAttribute('aria-label', v ? 'Visible to everyone. Drag down for Ghost mode' : 'Ghost mode. Drag up to be visible');
    kn.innerHTML = (v ? EYE : GH) + '<em>' + (v ? 'Visible' : 'Ghost') + '</em>';
    tr.innerHTML = '<span class="ar"></span>' + (v ? GH : EYE);
    kn.style.transform = 'translateY(' + (y != null ? y : (v ? -travel : 0)) + 'px)';
  }
  function make() {
    el = document.createElement('div'); el.className = 'plgv'; el.setAttribute('role', 'switch'); el.tabIndex = 0;
    el.innerHTML = '<span class="tr"></span><span class="kn"></span>';
    kn = el.querySelector('.kn'); tr = el.querySelector('.tr');
    document.body.appendChild(el);
    el.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      const base = on() ? -travel : 0;
      drag = { y0: e.clientY, base, y: base, id: e.pointerId };
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('drag');
    });
    el.addEventListener('pointermove', e => {
      if (!drag) return; e.stopPropagation();
      drag.y = Math.max(-travel, Math.min(0, drag.base + e.clientY - drag.y0));
      kn.style.transform = 'translateY(' + drag.y + 'px)';
    });
    const end = e => {
      if (!drag) return; e && e.stopPropagation();
      const moved = Math.abs(drag.y - drag.base);
      const want = moved < 6 ? on() : drag.y < -travel / 2;
      drag = null; el.classList.remove('drag');
      if (want !== on()) { set(want); try { navigator.vibrate && navigator.vibrate(12); } catch (_) {} }
      paint();
      if (moved < 6) { /* a tap: nudge the knob to show it slides */ kn.style.transform = 'translateY(' + ((on() ? -travel : 0) + (on() ? 10 : -10)) + 'px)'; setTimeout(() => paint(), 160); }
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', e => e.stopPropagation());
    ['touchstart', 'mousedown', 'wheel'].forEach(t => el.addEventListener(t, e => e.stopPropagation(), { passive: true }));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(!on()); paint(); } });
  }
  function place() {
    const rec = document.getElementById('rec'), sp = document.getElementById('stop');
    const sw = sp ? sp.getBoundingClientRect().width : 0;
    const show = rec && sp && rec.getClientRects().length > 0 && getComputedStyle(rec).visibility !== 'hidden' && sw > 0 && sw < 110 &&
      !rec.classList.contains('stopon') && !rec.classList.contains('rtst') && !document.querySelector('.mcal');
    if (!show) { if (el) el.style.display = 'none'; return; }
    if (!el) make();
    const sr = sp.getBoundingClientRect();
    let W, TH, KH, L, T;
    const rl = document.getElementById('rLive');
    /* Ali 10:40Z Dec 17: the slider lives INSIDE the map box (absolute), so it moves with the map in the same frame
       when the ride screen is swiped down / dismissed, instead of lagging behind as a separate fixed layer */
    const host = rl && rl.offsetWidth ? rl : rec;
    if (el.parentNode !== host) host.appendChild(el);
    el.style.zIndex = '60';
    if (rec.classList.contains('mapv') || !rl || !rl.offsetWidth) {
      /* full-screen ride map: right above STOP, STOP-wide */
      const H = Math.min(72, Math.round(sr.height)); W = Math.min(90, Math.round(sr.width)); TH = Math.round(H * 1.55 + 8); KH = H - 8;
      L = sr.left; T = sr.top - TH - 10;
    } else {
      /* normal ride screen: inside the mini map, on its right edge (where the full-screen button was) */
      const mr = rl.getBoundingClientRect();
      W = 52; L = mr.right - 10 - W; T = mr.top + 10; TH = Math.max(60, Math.round(mr.height - 20)); KH = Math.round(Math.min(W - 6, TH * 0.45));
    }
    el.style.display = 'block'; el.style.width = W + 'px'; el.style.height = TH + 'px';
    const hr = host.getBoundingClientRect();
    el.style.left = Math.round(L - hr.left - host.clientLeft) + 'px'; el.style.top = Math.round(T - hr.top - host.clientTop) + 'px';
    el.classList.toggle('sm', W < 60);
    kn.style.height = KH + 'px';
    travel = TH - 6 - KH;
    el.classList.toggle('sdim', sp.classList.contains('sdim'));
    if (!drag) paint();
  }


  /* one tap on the mini map: a faint hint, a hand double-tapping + "Double-tap for full screen" (Ali 12:08Z Dec 16) */
  const HAND = '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 26V11.5a3 3 0 0 1 6 0V23"/><path d="M25 22.5v-2a3 3 0 0 1 6 0v3"/><path d="M31 23v-1a3 3 0 0 1 6 0v8c0 7-4.5 12-11 12h-2c-4 0-6.5-1.6-8.7-4.3L9.6 33a2.9 2.9 0 0 1 4.3-3.9L19 33"/></svg>';
  st.textContent += `.plhint{position:absolute;z-index:59;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;border-radius:22px;
    background:rgba(0,0,0,.32);opacity:0;transition:opacity .25s ease}
  .plhint.on{opacity:1}
  .plhint .hd{position:relative;width:56px;height:56px}
  .plhint .hd svg{position:absolute;left:8px;top:12px;width:44px;height:44px;opacity:.85;transform-origin:22px 6px;animation:plhTap 1.3s ease-in-out infinite}
  .plhint .hd i{position:absolute;left:17px;top:9px;width:34px;height:34px;margin:-6px 0 0 -6px;border-radius:50%;border:2px solid rgba(255,255,255,.7);opacity:0;animation:plhRing 1.3s ease-out infinite}
  .plhint .hd i+i{animation-delay:.32s}
  .plhint em{font:600 13px/1.2 var(--sans,-apple-system,system-ui,sans-serif);font-style:normal;color:rgba(255,255,255,.85);text-shadow:0 1px 6px rgba(0,0,0,.6)}
  @keyframes plhTap{0%,100%{transform:translateY(0) scale(1)}12%{transform:translateY(4px) scale(.94)}24%{transform:translateY(0) scale(1)}36%{transform:translateY(4px) scale(.94)}48%{transform:translateY(0) scale(1)}}
  @keyframes plhRing{0%,8%{opacity:0;transform:scale(.4)}12%{opacity:.8;transform:scale(.5)}40%{opacity:0;transform:scale(1.25)}100%{opacity:0}}
  @media (prefers-reduced-motion:reduce){.plhint .hd svg,.plhint .hd i{animation:none}}`;
  let hint = null, hintT = 0, hintOff = 0;
  function hintShow(rl) {
    if (!rl || !rl.offsetWidth) return;
    if (!hint) { hint = document.createElement('div'); hint.className = 'plhint'; hint.innerHTML = '<span class="hd"><i></i><i></i>' + HAND + '</span><em>Double-tap for full screen</em>'; }
    if (hint.parentNode !== rl) rl.appendChild(hint);
    Object.assign(hint.style, { left: '0px', top: '0px', width: '100%', height: '100%', zIndex: '61' });
    hint.style.display = 'flex'; requestAnimationFrame(() => hint.classList.add('on'));
    clearTimeout(hintOff); hintOff = setTimeout(hintHide, 2400);
  }
  function hintHide() { if (!hint) return; hint.classList.remove('on'); clearTimeout(hintOff); setTimeout(() => { if (hint && !hint.classList.contains('on')) hint.style.display = 'none'; }, 260); }
  /* Ali 12:00Z Dec 16: no full-screen button on the mini map. Double-tap the mini map = full screen; the top-left button exits. */
  st.textContent += '#rec:not(.mapv) #rmFull{display:none!important}#rec:not(.mapv) .rlive .rmb{right:72px!important;left:auto!important}';
  let lastTap = null;
  const dbl = (x, y, e) => {
    const rec = document.getElementById('rec'), rl = document.getElementById('rLive');
    if (!rec || !rl || rec.classList.contains('mapv') || !rl.contains(e.target) || (el && el.contains(e.target)) || e.target.closest('button')) { lastTap = null; return; }
    const now = Date.now();
    if (lastTap && now - lastTap.t < 400 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
      lastTap = null; clearTimeout(hintT); hintHide(); e.stopPropagation(); if (e.cancelable) e.preventDefault();
      try { if (typeof setMapV === 'function') setMapV(true); } catch (_) {}
    } else { lastTap = { t: now, x, y }; clearTimeout(hintT); hintT = setTimeout(() => { if (lastTap && lastTap.t === now) hintShow(rl); }, 420); }
  };
  document.addEventListener('touchstart', e => { if (e.touches.length === 1) dbl(e.touches[0].clientX, e.touches[0].clientY, e); else lastTap = null; }, { capture: true, passive: false });
  document.addEventListener('mousedown', e => { if (!('ontouchstart' in window)) dbl(e.clientX, e.clientY, e); }, true);
  /* a drag or swipe on the mini map is not a tap: no double-tap hint for it */
  document.addEventListener('touchmove', e => { const t = e.touches[0]; if (lastTap && t && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) > 10) { lastTap = null; clearTimeout(hintT); } }, { capture: true, passive: true });
  document.addEventListener('dblclick', e => { const rl = document.getElementById('rLive'), rec = document.getElementById('rec'); if (rl && rec && !rec.classList.contains('mapv') && rl.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
  setInterval(place, 250);
})();

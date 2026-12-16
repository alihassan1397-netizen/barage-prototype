/* Ride screen Ghost / Visible slider (Ali 11:55Z Dec 16): sits right above STOP, same look as STOP and REPORT
   (dark frame, inner knob). The knob rests at the bottom = Ghost. Drag it up = Visible (everyone on Pitlean sees you);
   drag it back down = Ghost. Replaces the small Ghost/Visible button at the top right of the ride map. */
(function () {
  'use strict';
  const GH = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c-4.4 0-7.5 3.4-7.5 7.8v10.4c0 .7.8 1 1.3.6l1.6-1.3 1.6 1.3c.3.3.8.3 1.1 0L12 20l1.9 1.3c.3.3.8.3 1.1 0l1.6-1.3 1.6 1.3c.5.4 1.3.1 1.3-.6V10.3c0-4.4-3.1-7.8-7.5-7.8zM9.3 11.6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5.4 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const on = () => { try { return typeof gvsOn === 'function' ? gvsOn() : false; } catch (_) { return false; } };
  const set = v => { try { if (typeof gvsSet === 'function') gvsSet(v); } catch (_) {} };
  const st = document.createElement('style');
  st.textContent = `
  .plgv{position:fixed;display:none;z-index:60;padding:3px;border-radius:22px;background:rgba(20,8,10,.94);border:1px solid rgba(255,255,255,.28);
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
  #rec .rgvb,#rec .rgv{display:none!important}`;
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
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(!on()); paint(); } });
  }
  function place() {
    const rec = document.getElementById('rec'), sp = document.getElementById('stop');
    const sw = sp ? sp.getBoundingClientRect().width : 0;
    const show = rec && sp && rec.getClientRects().length > 0 && getComputedStyle(rec).visibility !== 'hidden' && sw > 0 && sw < 110 &&
      !rec.classList.contains('stopon') && !rec.classList.contains('rtst') && !document.querySelector('.mcal');
    if (!show) { if (el) el.style.display = 'none'; return; }
    if (!el) make();
    if (!el.isConnected) document.body.appendChild(el);
    const sr = sp.getBoundingClientRect(), W = Math.min(90, Math.round(sr.width)), H = Math.min(72, Math.round(sr.height)), TH = Math.round(H * 1.55 + 8);
    const z = parseInt(getComputedStyle(sp).zIndex, 10), rz = parseInt(getComputedStyle(rec).zIndex, 10);
    el.style.zIndex = String(Math.max(isNaN(z) ? 0 : z, isNaN(rz) ? 0 : rz) + 1);
    el.style.display = 'block'; el.style.width = W + 'px'; el.style.height = TH + 'px';
    el.style.left = Math.round(sr.left) + 'px'; el.style.top = Math.round(sr.top - TH - 10) + 'px';
    kn.style.height = (H - 8) + 'px';
    travel = TH - 6 - (H - 8);
    el.classList.toggle('sdim', sp.classList.contains('sdim'));
    if (!drag) paint();
  }
  setInterval(place, 250);
})();

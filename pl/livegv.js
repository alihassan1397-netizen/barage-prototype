/* Live map Ghost / Visible slider (Ali 09:02Z Dec 17): same drag slider as the ride screen (pl/ridegv.js, .plgv look),
   replacing the old tap-to-open Ghost/Visible picker (.lgvbl). Knob at the bottom = Ghost, drag up = Visible.
   Sits bottom-left in the same column as the locate and REPORT buttons. */
(function () {
  'use strict';
  const GH = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c-4.4 0-7.5 3.4-7.5 7.8v10.4c0 .7.8 1 1.3.6l1.6-1.3 1.6 1.3c.3.3.8.3 1.1 0L12 20l1.9 1.3c.3.3.8.3 1.1 0l1.6-1.3 1.6 1.3c.5.4 1.3.1 1.3-.6V10.3c0-4.4-3.1-7.8-7.5-7.8zM9.3 11.6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5.4 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const H = 122, KH = 54; /* track height, knob height (56 px wide like the locate button) */
  const on = () => { try { return typeof gvsOn === 'function' ? gvsOn() : false; } catch (_) { return false; } };
  const set = v => { try { if (typeof gvsSet === 'function') gvsSet(v); } catch (_) {} };
  const st = document.createElement('style');
  st.textContent = `
  .lvfs .lgvbl{display:none!important}
  .plgv.lvs{position:absolute;display:block;left:22px;width:56px;height:${H}px;z-index:7;bottom:calc(var(--dockh,80px) - 4px);
    background:rgba(20,20,23,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 22px rgba(0,0,0,.35);
    transition:bottom .35s cubic-bezier(.22,1,.36,1),opacity .2s,border-color .25s}
  .plgv.lvs.on{border-color:rgba(31,174,85,.7)}
  html body.rbar .plgv.lvs{bottom:calc(var(--dockh,80px) - 4px + 72px)}
  .plgv.lvs .kn{height:${KH}px}
  .plgv.lvs .kn em{font-size:10.5px}
  html body .lvfs .lvloc,html body #lvLoc.lvloc{bottom:calc(var(--dockh,80px) - 4px + ${H + 14}px)!important}
  html body.rbar .lvfs .lvloc,html body.rbar #lvLoc.lvloc{bottom:calc(var(--dockh,80px) - 4px + ${H + 86}px)!important}
  .lvintro .plgv.lvs{opacity:0!important;pointer-events:none!important}
  .lvintro-out .plgv.lvs{animation:lviIn .4s cubic-bezier(.22,1,.36,1) .1s both}
  html.pl-spec .plgv.lvs{display:none!important}
  /* REPORT on the Live map: softer yellow at rest, full when pressed; icon optically centred (Ali 09:02Z Dec 17) */
  html body .plwarn.lv{opacity:.62;transition:opacity .2s,transform .2s!important}
  html body .plwarn.lv:active{opacity:1}
  html body .plwarn.lv svg{transform:translateY(-1.5px)}`;
  document.head.appendChild(st);

  const travel = H - 8 - KH;
  function build(old) {
    const el = document.createElement('div'); el.className = 'plgv lvs'; el.setAttribute('role', 'switch'); el.tabIndex = 0; el.setAttribute('data-keep-pop', '');
    el.innerHTML = '<span class="tr"></span><span class="kn"></span>';
    const kn = el.querySelector('.kn'), tr = el.querySelector('.tr');
    let drag = null, last = null;
    const paint = y => {
      const v = on(); last = v;
      el.classList.toggle('on', v);
      el.setAttribute('aria-checked', String(v));
      el.setAttribute('aria-label', v ? 'Visible to everyone. Drag down for Ghost mode' : 'Ghost mode. Drag up to be visible');
      kn.innerHTML = (v ? EYE : GH) + '<em>' + (v ? 'Visible' : 'Ghost') + '</em>';
      tr.innerHTML = '<span class="ar"></span>' + (v ? GH : EYE);
      kn.style.transform = 'translateY(' + (y != null ? y : (v ? -travel : 0)) + 'px)';
    };
    el.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      const base = on() ? -travel : 0;
      drag = { y0: e.clientY, base, y: base };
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
      if (want !== on()) { set(want); try { window.plHaptic ? window.plHaptic('light') : navigator.vibrate && navigator.vibrate(12); } catch (_) {} }
      paint();
      if (moved < 6) { kn.style.transform = 'translateY(' + ((on() ? -travel : 0) + (on() ? 10 : -10)) + 'px)'; setTimeout(() => paint(), 160); }
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', e => e.stopPropagation());
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(!on()); paint(); } });
    el._tick = () => { if (!drag && on() !== last) paint(); };
    old.parentNode.insertBefore(el, old);
    paint();
    return el;
  }
  function tick() {
    document.querySelectorAll('.lvfs .lgvbl').forEach(old => {
      const p = old.parentNode; if (!p) return;
      const el = p.querySelector(':scope > .plgv.lvs') || build(old);
      el._tick && el._tick();
    });
  }
  setInterval(tick, 400);
  document.addEventListener('DOMContentLoaded', tick);
})();

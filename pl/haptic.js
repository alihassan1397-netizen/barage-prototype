/* Haptic feedback on every button (Ali 15:04Z Dec 16: "Haptic feedback for playing with ride button plus all buttons").
   iPhone Safari and the app's web view have no navigator.vibrate. Since iOS 18 a native switch (<input type=checkbox switch>)
   gives a real tap when it is toggled from a touch, so a hidden one is toggled on every press. Android/Chrome uses
   navigator.vibrate. If the iPhone app announces its own haptics (window.__PLN.haptic), the app's Taptic engine is used instead.
   window.plHaptic(kind): 'light' (buttons), 'medium' (ride button, Start ride, STOP), 'heavy', 'tick' (slider steps). */
(function () {
  'use strict';
  let sw = null, lab = null, last = 0;
  function mk() {
    if (lab && lab.isConnected) return;
    lab = document.createElement('label');
    lab.setAttribute('aria-hidden', 'true');
    lab.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    sw = document.createElement('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
    lab.appendChild(sw); document.body.appendChild(lab);
  }
  const VIB = { light: 8, tick: 5, medium: 16, heavy: [22, 30, 22] };
  function haptic(kind) {
    kind = kind || 'light';
    const now = performance.now(); if (now - last < 45) return; last = now;
    try { if (window.__PLN && window.__PLN.haptic && window.webkit && webkit.messageHandlers && webkit.messageHandlers.pl) { webkit.messageHandlers.pl.postMessage({ t: 'haptic', k: kind }); return; } } catch (_) {}
    try { if (navigator.vibrate && !/iPhone|iPad|iPod/.test(navigator.userAgent)) { navigator.vibrate(VIB[kind] || 8); return; } } catch (_) {}
    /* Ali 11:17Z Dec 17: the hidden switch must never take focus, or a text/date field that was just tapped loses it (Host a ride name + departure did nothing) */
    const fire = () => { const a = document.activeElement; lab.click(); if (document.activeElement === sw) { try { sw.blur(); } catch (_) {} if (a && a !== sw && a !== document.body && a.focus) { try { a.focus({ preventScroll: true }); } catch (_) {} } } };
    try { mk(); fire(); if (kind === 'heavy') setTimeout(() => { try { fire(); } catch (_) {} }, 90); } catch (_) {}
  }
  window.plHaptic = haptic;
  const BIG = '#recBtn,#rGo,.go,#stop,#slK,#rDemo,#rTest,#rCal,.plwarn,.plrc,.plgv';
  const TAP = 'button,[role=button],[role=switch],[role=tab],a[href],.urow,.li,label,summary,[data-v],[data-rk],[data-rm]';
  /* iOS only lets the switch buzz inside a real user action (touchend / click), so: click for normal buttons; touchend for the
     ride controls that are pressed or slid without a click (REPORT, Ghost slider, slide-to-stop). One buzz per press. */
  const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]),textarea,select,[contenteditable=""],[contenteditable=true]';
  const pick = t => { if (!t || !t.closest) return null; if (t.closest(FIELD)) return null; /* typing / date fields: no buzz, keep their focus and picker */ const big = t.closest(BIG); if (big) return [big, 'medium']; const b = t.closest(TAP); if (!b || b.disabled || (lab && lab.contains(b))) return null; return [b, 'light']; };
  document.addEventListener('touchend', e => {
    const p = pick(e.target); if (!p || p[1] !== 'medium') return; p[0]._hp = performance.now(); haptic('medium');
  }, { capture: true, passive: true });
  document.addEventListener('click', e => {
    if (!e.isTrusted) return; const p = pick(e.target); if (!p) return;
    if (p[0]._hp && performance.now() - p[0]._hp < 700) return; haptic(p[1]);
  }, { capture: true, passive: true });
})();

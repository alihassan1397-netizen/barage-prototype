/* Tap anywhere that isn't a text field (or a button/link) while typing = hide the keyboard. */
(function () {
  'use strict';
  const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]),textarea,[contenteditable=""],[contenteditable=true]';
  const KEEP = TYPING + ',select,button,a,label,[role=button],.plh-btn';
  let sx = 0, sy = 0, moved = false;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; moved = false; }, { passive: true, capture: true });
  document.addEventListener('touchmove', e => { const t = e.touches[0]; if (Math.abs(t.clientX - sx) + Math.abs(t.clientY - sy) > 10) moved = true; }, { passive: true, capture: true });
  function off(e) {
    const a = document.activeElement;
    if (!a || !a.matches || !a.matches(TYPING)) return;
    const t = e.target;
    if (t && t.closest && t.closest(KEEP)) return;
    a.blur();
  }
  /* a real tap only (a scroll/drag keeps the keyboard) */
  document.addEventListener('touchend', e => { if (!moved) off(e); }, { passive: true, capture: true });
  document.addEventListener('mousedown', e => { if (!('ontouchstart' in window)) off(e); }, true);
})();

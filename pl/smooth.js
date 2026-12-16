/* Pitlean: swipe in from the left edge of the screen to leave a full-screen page (Ali, Dec 15-16).
   Works on the bike page, chats and other full-screen sheets, the ride start screen and the Garage page.
   The page follows your finger; let go past a third of the screen (or flick) and it closes, otherwise it springs back.
   Pages that already have their own swipe-back (rider profile, friends list) keep theirs. */
(function () {
  'use strict';
  const EDGE = 28;
  const X = () => window.PLX || {};
  /* the topmost full-screen thing that is open, with how to close it */
  function target() {
    const bv = [...document.querySelectorAll('.plbv:not(.out)')].pop();
    if (bv) return { el: bv, close: () => { const b = bv.querySelector('[data-x]'); b ? b.click() : bv.remove(); } };
    const sh = document.querySelector('#sheet.on');
    if (sh && (sh.classList.contains('chatfull') || sh.classList.contains('full') || sh.getBoundingClientRect().top < 60)) {
      return { el: sh, close: () => { try { closeSheet(); } catch (_) {} } };
    }
    if (window.UI && UI.open) return null; /* UI pages (pl/ui.js) handle their own swipe */
    if (document.querySelector('#modal.on,.rpg,.plfl,.mcal,.phv.on,.plks,.crop')) return null;
    const rec = document.querySelector('#rec.on');
    if (rec) {
      const R = X().R;
      if (R && R.on) return null; /* never while riding */
      if (!rec.querySelector('.rstart')) return null;
      return { el: rec, close: () => { try { recClose(); } catch (_) {} } };
    }
    if (X().VIEW === 'garage') {
      const g = document.getElementById('v-garage');
      if (g) return { el: g, close: () => { try { go('home'); } catch (_) {} }, view: 1 };
    }
    return null;
  }
  let st = null;
  addEventListener('touchstart', e => {
    st = null; if (e.touches.length !== 1) return; const t = e.touches[0];
    if (t.clientX > EDGE) return;
    const tg = target(); if (!tg) return;
    st = { ...tg, x: t.clientX, y: t.clientY, t: performance.now(), dx: 0, lock: 0 };
    e.stopPropagation(); /* the page's own tab swipe and older edge handlers stay out of it */
  }, { capture: true, passive: true });
  addEventListener('touchmove', e => {
    if (!st) return; const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.lock) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { st = null; return; } if (dx < 10) return; st.lock = 1; }
    e.preventDefault(); e.stopPropagation();
    st.dx = Math.max(0, dx); const el = st.el;
    el.style.transition = 'none'; el.style.transform = `translateX(${st.dx}px)`;
    if (!st.view) el.style.boxShadow = '-18px 0 40px rgba(0,0,0,.5)';
  }, { capture: true, passive: false });
  const end = e => {
    if (!st) return; const s = st; st = null; if (!s.lock) return;
    e.stopPropagation();
    const v = s.dx / Math.max(1, performance.now() - s.t), el = s.el, W = innerWidth;
    const go = s.dx > W * 0.33 || (s.dx > 50 && v > 0.5);
    el.style.transition = 'transform .24s cubic-bezier(.22,1,.36,1)';
    if (go) {
      el.style.transform = `translateX(${W}px)`;
      /* once it is off screen, hide it and let the page close itself the normal way, then clean up */
      setTimeout(() => { el.style.visibility = 'hidden'; s.close(); setTimeout(() => { el.style.transition = 'none'; el.style.transform = ''; el.style.boxShadow = ''; el.style.visibility = ''; requestAnimationFrame(() => { el.style.transition = ''; }); }, 480); }, 200);
    } else {
      el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; el.style.boxShadow = ''; }, 260);
    }
  };
  addEventListener('touchend', end, { capture: true });
  addEventListener('touchcancel', end, { capture: true });
})();

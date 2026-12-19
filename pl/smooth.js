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
    /* rider profile page and friends list: topmost one wins */
    const pg = [...document.querySelectorAll('.rpg:not(.out),.plfl.on')].pop();
    if (pg) return { el: pg, close: () => { const b = pg.querySelector('#rpgX,.tp button'); b ? b.click() : pg.remove(); } };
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
  const NOSW = (t, root) => {
    if (t.closest('input,select,textarea,canvas,video,.mapc,.maplibregl-map,.chips,.phrow,.seek,.vol,[data-noswipe],.grab')) return true;
    for (let n = t; n && n !== root; n = n.parentElement) { if (n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true; }
    return false;
  };
  let st = null;
  addEventListener('touchstart', e => {
    st = null; if (e.touches.length !== 1) return; const t = e.touches[0];
    const tg = target(); if (!tg) return;
    const edge = t.clientX <= EDGE;
    /* full-screen pages (not the Garage tab view): start anywhere, like iOS; skip fields, maps, sliders and side-scrolling rows */
    if (!edge && (tg.view || NOSW(e.target, tg.el) || (window.tabRowIn && tabRowIn(tg.el)))) return; /* pages with a tab row: edge only, side swipes switch tabs */
    st = { ...tg, x: t.clientX, y: t.clientY, t: performance.now(), dx: 0, lock: 0 };
    if (edge) e.stopPropagation(); /* the page's own tab swipe and older edge handlers stay out of it */
  }, { capture: true, passive: true });
  addEventListener('touchmove', e => {
    if (!st) return; const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.lock) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = null; return; } if (dx < 8 || dx < Math.abs(dy) * 1.2) return; st.lock = 1; }
    e.preventDefault(); e.stopPropagation();
    { const x = Math.max(0, dx), now = performance.now(); if (now > (st.lt || 0)) { st.v = (x - (st.lx || 0)) / (now - (st.lt || st.t)); st.lx = x; st.lt = now; } st.dx = x; }
    const el = st.el;
    if (!st.live) {
      /* Ali 09:20Z Dec 19 (laggy exit from a chat): pages like the chat sheet have a CSS transition marked !important, which beat the
         old inline "transition:none", so every finger move restarted a half-second slide and the page dragged behind the finger.
         Now the "none" is !important too, the page gets its own GPU layer once, and the shadow is set once, not on every move. */
      st.live = 1;
      el.style.setProperty('transition', 'none', 'important');
      el.style.willChange = 'transform';
      if (!st.view) el.style.boxShadow = '-18px 0 40px rgba(0,0,0,.5)';
    }
    /* one paint per screen frame, however many touch events arrive */
    if (!st.raf) { const s = st; s.raf = requestAnimationFrame(() => { s.raf = 0; if (st === s) s.el.style.transform = `translate3d(${s.dx}px,0,0)`; }); }
  }, { capture: true, passive: false });
  const end = e => {
    if (!st) return; const s = st; st = null; if (!s.lock) return;
    e.stopPropagation();
    const v = performance.now() - (s.lt || 0) < 80 ? (s.v || 0) : 0, el = s.el, W = innerWidth;
    /* iOS-style: a rightward flick or past ~40% closes; the finish speed follows the throw */
    const go = v > 0.35 || (s.dx > W * 0.4 && v > -0.2);
    const ms = Math.round(Math.max(150, Math.min(320, (go ? W - s.dx : s.dx) / Math.max(1.4, Math.abs(v)))));
    cancelAnimationFrame(s.raf);
    const T = v => el.style.setProperty('transition', v, 'important');
    const clean = () => { el.style.removeProperty('transition'); el.style.boxShadow = ''; el.style.willChange = ''; };
    el.style.transform = `translate3d(${s.dx}px,0,0)`; void el.offsetWidth; /* start the finish from where the finger let go */
    T(`transform ${ms}ms cubic-bezier(.2,.8,.25,1)`);
    if (go) {
      el.style.transform = `translate3d(${W}px,0,0)`;
      /* once it is off screen, hide it and let the page close itself the normal way, then clean up */
      setTimeout(() => { el.style.visibility = 'hidden'; s.close(); setTimeout(() => { T('none'); el.style.transform = ''; el.style.visibility = ''; requestAnimationFrame(clean); }, 480); }, ms);
    } else {
      el.style.transform = '';
      setTimeout(clean, ms + 30);
    }
  };
  addEventListener('touchend', end, { capture: true });
  addEventListener('touchcancel', end, { capture: true });
})();

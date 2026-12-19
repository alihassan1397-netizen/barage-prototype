/* Pull to refresh (Ali 10:29Z Dec 16): at the top of a tab, pull down to reload its data.
   A round spinner follows the finger, past the line it spins while friends, invites and the leaderboard reload, then the tab redraws.
   Not on the Live map (dragging moves the map there), not over open pages, sheets or the ride screen. */
(() => {
  const PULL = 64, MAX = 110;
  let st = null, busy = false;
  const ico = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  let el = null;
  const ind = () => { if (!el) { el = document.createElement('div'); el.className = 'ptr'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = ico; document.body.append(el); } return el; };
  /* VIEW lives inside index.html's block scope, so read it through window.PLX (Dec 17) */
  const view = () => { try { return (window.PLX && PLX.VIEW) || ''; } catch (_) { return ''; } };
  /* Ali 08:37Z Dec 19 "swipe down doesn't refresh": the Live map stays in the page (hidden) with .lvfs, which blocked pulling on every tab.
     Only overlays you can actually see count now, and pulling works on rider profiles (.rpg) too, when they're at the top. */
  const seen = sel => [...document.querySelectorAll(sel)].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const scrolled = t => { for (let e = t; e && e !== document.body; e = e.parentElement) if (e.scrollTop > 0) return true; return false; };
  const blocked = t => (view() === 'live' && !document.querySelector('.rpg')) || window.scrollY > 0 || seen('.upg,#sheet.on,#modal.on,#rec.on,.mscrim,.crop,.phv.on,.mapc.full') || document.body.classList.contains('locked') ||
    (t && (scrolled(t) || (t.closest && t.closest('canvas,.mapc,input,textarea,select,.chips,.phrow,.rbk,.rbpk,.dock,.top5,[data-noptr],.plsb,.plcx'))));
  const show = (p, go) => { const e = ind(); e.classList.toggle('go', !!go); const k = Math.min(1, p / PULL);
    e.style.opacity = String(k); e.style.transform = `translateY(${p - 44}px) scale(${.6 + .4 * k})`; e.firstChild.style.transform = e.classList.contains('spin') ? '' : `rotate(${p * 3.2}deg)`; };
  const hide = () => { const e = ind(); e.classList.add('go'); e.style.opacity = '0'; e.style.transform = 'translateY(-60px) scale(.6)'; setTimeout(() => e.classList.remove('spin', 'ok'), 350); };
  async function refresh() {
    busy = true; const e = ind(); e.classList.add('spin'); e.firstChild.style.transform = ''; show(PULL, true);
    const t0 = performance.now();
    const jobs = [];
    try { window.PLF && PLF.load && jobs.push(PLF.load(true)); } catch (_) {}
    try { window.PLI && PLI.load && jobs.push(PLI.load(true)); } catch (_) {}
    /* Chats tab (Ali 18:23Z Dec 17): swiping down reloads the chats themselves and chat requests */
    if (view() === 'chats') {
      try { window.PLC && PLC.reload && jobs.push(PLC.reload()); } catch (_) {}
      try { window.PLR && PLR.load && jobs.push(PLR.load()); } catch (_) {}
    }
    /* a rider profile is open: reload riders (photos, rides, counters) and redraw that profile in place */
    const pg = document.querySelector('.rpg[data-rid]');
    if (pg) { try { window.PLC && PLC.refreshRiders && jobs.push(PLC.refreshRiders()); } catch (_) {} }
    await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 5000))]);
    try { window.PLB && PLB.refresh && PLB.refresh(); } catch (_) {}
    try { typeof render === 'function' && render(); } catch (_) {}
    if (pg && pg.isConnected && typeof riderPage === 'function') { try { riderPage.quiet = 1; riderPage(pg.dataset.rid); } catch (_) {} riderPage.quiet = 0; }
    const wait = Math.max(0, 650 - (performance.now() - t0)); await new Promise(r => setTimeout(r, wait));
    e.classList.remove('spin'); e.classList.add('ok'); navigator.vibrate && navigator.vibrate(8);
    setTimeout(() => { hide(); busy = false; }, 250);
  }
  document.addEventListener('touchstart', e => {
    st = null; if (busy || e.touches.length !== 1 || blocked(e.target)) return;
    const t = e.touches[0]; st = { x: t.clientX, y: t.clientY, on: false, p: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!st) return; const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.on) {
      if (dy > 8 && dy > Math.abs(dx) * 1.4 && window.scrollY <= 0) { st.on = true; st.y = t.clientY - 8; ind().classList.remove('go'); }
      else if (Math.abs(dx) > 10 || dy < -6) { st = null; return; } else return;
    }
    e.preventDefault();
    const d = Math.max(0, t.clientY - st.y); st.p = Math.min(MAX, d * .55); show(st.p);
  }, { passive: false });
  const end = () => { if (!st) return; const s = st; st = null; if (!s.on) return; if (s.p >= PULL) refresh(); else hide(); };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', () => { if (st && st.on) hide(); st = null; }, { passive: true });
  window.PLPtr = { refresh };
})();

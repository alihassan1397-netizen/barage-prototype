/* Pull to refresh (Ali 10:29Z Dec 16): at the top of a tab, pull down to reload its data.
   A round spinner follows the finger, past the line it spins while friends, invites and the leaderboard reload, then the tab redraws.
   Not on the Live map (dragging moves the map there), not over open pages, sheets or the ride screen. */
(() => {
  const PULL = 64, MAX = 110;
  let st = null, busy = false;
  /* Ali 08:49Z Dec 19 picked "7 Line art" of 10 piston start-ups (previews/pull-refresh/pistons-10-options.mp4):
     grey crank wheel + rod + piston. Pulling cranks it by hand, loading = sputtering with small sparks, done = it fires up and revs. */
  const G1 = '#6a6a72', G2 = '#a4a4ac', G3 = '#dcdce2', R = 6, LR = 15, CY = 9;
  let ang = 0, mode = 'pull', t0 = 0, raf = 0, last = 0;
  const spark = a => { if (!a) return ''; const r = 3 + 4 * a; return `<path transform="translate(0 -27)" opacity="${a}" d="M0 ${-r}L${r * .28} ${-r * .28}L${r} 0L${r * .28} ${r * .28}L0 ${r}L${-r * .28} ${r * .28}L${-r} 0L${-r * .28} ${-r * .28}Z" fill="#f2f2f5"/>`; };
  const drawEngine = (sp, fast, shake) => {
    const th = ang * Math.PI / 180, d = R * Math.cos(th) + Math.sqrt(LR * LR - Math.pow(R * Math.sin(th), 2)), px = Math.sin(th) * R, py = CY - Math.cos(th) * R;
    const pc = fast > .2 ? G3 : G2;
    return `<svg viewBox="-24 -24 48 48" fill="none"><g transform="translate(${shake} 0)" stroke-linecap="round">${spark(sp)}
      <circle cx="0" cy="${CY}" r="${R + 3}" stroke="${G1}" stroke-width="1.6"/>
      <line x1="0" y1="${CY}" x2="${px}" y2="${py}" stroke="${G2}" stroke-width="1.6"/>
      <line x1="${px}" y1="${py}" x2="0" y2="${CY - d}" stroke="${G2}" stroke-width="1.6"/>
      <rect x="-8" y="${CY - d - 5.5}" width="16" height="11" rx="2" fill="${pc}" stroke="none"/></g></svg>`;
  };
  let el = null;
  const ind = () => { if (!el) { el = document.createElement('div'); el.className = 'ptr'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = drawEngine(0, 0, 0); document.body.append(el); } return el; };
  /* engine loop while loading ('try') and firing up ('fire') */
  const loop = now => {
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now; const u = (now - t0) / 1000; let spd, sp = 0, shake = 0, fast = 0;
    if (mode === 'try') { spd = 300 + 160 * Math.sin(u * 11) + 120 * Math.sin(u * 23); sp = (Math.sin(u * 37) > .82) ? .55 : 0; shake = Math.sin(u * 60) * .3; }
    else if (mode === 'fire') { const k = Math.min(1, u / .45); spd = 500 + 3400 * k; fast = k; sp = Math.floor(now / 33) % 2 ? 1 : .5; shake = Math.sin(u * 170) * .9; }
    else { raf = 0; return; }
    ang += spd * dt; ind().innerHTML = drawEngine(sp, fast, shake); raf = requestAnimationFrame(loop);
  };
  const run = m => { mode = m; t0 = performance.now(); last = 0; if (!raf) raf = requestAnimationFrame(loop); };
  const stop = () => { mode = 'pull'; if (raf) cancelAnimationFrame(raf); raf = 0; };
  /* VIEW lives inside index.html's block scope, so read it through window.PLX (Dec 17) */
  const view = () => { try { return (window.PLX && PLX.VIEW) || ''; } catch (_) { return ''; } };
  /* Ali 08:37Z Dec 19 "swipe down doesn't refresh": the Live map stays in the page (hidden) with .lvfs, which blocked pulling on every tab.
     Only overlays you can actually see count now, and pulling works on rider profiles (.rpg) too, when they're at the top. */
  const seen = sel => [...document.querySelectorAll(sel)].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const scrolled = t => { for (let e = t; e && e !== document.body; e = e.parentElement) if (e.scrollTop > 0) return true; return false; };
  const blocked = t => (view() === 'live' && !document.querySelector('.rpg')) || window.scrollY > 0 || seen('.upg,#sheet.on,#modal.on,#rec.on,.mscrim,.crop,.phv.on,.mapc.full') || document.body.classList.contains('locked') ||
    (t && (scrolled(t) || (t.closest && t.closest('canvas,.mapc,input,textarea,select,.chips,.phrow,.rbk,.rbpk,.dock,.top5,[data-noptr],.plsb,.plcx'))));
  const show = (p, go) => { const e = ind(); e.classList.toggle('go', !!go); const k = Math.min(1, p / PULL);
    e.style.opacity = String(k); e.style.transform = `translateY(${p - 44}px) scale(${.6 + .4 * k})`; if (mode === 'pull') { ang = p * 4.5; e.innerHTML = drawEngine(0, 0, 0); } };
  const hide = () => { const e = ind(); e.classList.add('go'); e.style.opacity = '0'; e.style.transform = 'translateY(-60px) scale(.6)'; setTimeout(() => { e.classList.remove('spin', 'ok'); stop(); }, 350); };
  async function refresh() {
    busy = true; const e = ind(); show(PULL, true); e.classList.add('spin'); run('try');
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
    /* refreshed: the engine fires up and revs, then slides away */
    e.classList.remove('spin'); e.classList.add('ok'); run('fire'); try { window.plHaptic ? plHaptic('medium') : navigator.vibrate && navigator.vibrate(8); } catch (_) {}
    setTimeout(() => { hide(); busy = false; }, 750);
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

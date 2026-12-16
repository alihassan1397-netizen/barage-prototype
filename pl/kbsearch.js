/* Pitlean: Find riders search (Ali 08:37Z Dec 16).
   Pressing a "Find riders" / "People" button turns that button itself into a search bar: the button grows
   into the bar at the top, the keyboard comes up, and the results list fills the space between the bar and
   the keyboard. The list area never changes size while typing (results are top-aligned in a fixed box),
   so nothing shrinks, jumps or slides under the keyboard. On computers the same bar opens as a centred
   panel of fixed height. Results come from riderRows(q); tapping one opens that rider's profile.
   API: PLFind.open(sourceEl), PLFind.close(). PLKS.close kept for older callers. */
(function () {
  'use strict';
  const EASE = 'cubic-bezier(.22,1,.36,1)', DUR = 320;
  const desk = () => matchMedia('(hover:hover) and (pointer:fine) and (min-width:700px)').matches;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
  const ICX = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const css = `
  .plfd{position:fixed;left:0;right:0;top:0;height:100%;z-index:700;-webkit-tap-highlight-color:transparent;font-family:var(--sans,Inter,system-ui,sans-serif)}
  .plfd-bg{position:absolute;inset:-200px 0;background:#0b0b0d}
  .plfd-p{position:absolute;inset:0;display:flex;flex-direction:column;min-height:0}
  .plfd-bar{flex:none;display:flex;align-items:center;gap:12px;padding:calc(env(safe-area-inset-top) + 10px) 16px 10px}
  .plfd-f{flex:1;min-width:0;display:flex;align-items:center;gap:10px;height:50px;padding:0 8px 0 16px;margin:0;border-radius:16px;background:#1f1f23;color:#c8c8cd;box-sizing:border-box;box-shadow:inset 0 0 0 1.5px transparent;transition:box-shadow .2s}
  .plfd-f:focus-within{box-shadow:inset 0 0 0 1.5px rgba(232,48,74,.85)}
  .plfd-f svg{flex:none}
  .plfd-f input{flex:1;min-width:0;height:100%;background:none;border:0;outline:0;color:#fff;font:400 17px/1.2 var(--sans,inherit);padding:0;-webkit-appearance:none;appearance:none}
  .plfd-f input::placeholder{color:#8e8e96}
  .plfd-f input::-webkit-search-cancel-button{display:none}
  .plfd-x{flex:none;width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:#1f1f23;padding:0;box-shadow:none;transition:opacity .15s}
  .plfd-x i{width:20px;height:20px;border-radius:50%;background:#8e8e96;display:grid;place-items:center}
  .plfd-x[hidden]{display:grid;opacity:0;pointer-events:none}
  .plfd-c{flex:none;border:0;background:none;box-shadow:none;color:#fff;font:600 16px/1 var(--sans,inherit);padding:12px 2px;width:auto;height:auto;min-width:0}
  .plfd-cap{flex:none;height:30px;display:flex;align-items:center;padding:0 20px;color:#8e8e96;font:500 13px/1 var(--sans,inherit);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .plfd-res{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px;padding:2px 16px calc(16px + env(safe-area-inset-bottom))}
  .plfd.kb .plfd-res{padding-bottom:12px}
  .plfd-res>.li{flex:none;min-height:68px;display:flex;align-items:center;gap:12px;padding:10px 14px;border:0!important;border-radius:18px!important;background:#1a1a1e!important;text-align:left;width:100%;box-sizing:border-box;color:#fff;transition:background .15s}
  .plfd-res>.li:active{background:#242429!important}
  .plfd-res>.li .av{width:46px!important;height:46px!important;flex:none}
  .plfd-res>.li .t{font:600 16px/1.25 var(--sans,inherit);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .plfd-res>.li .s{font:400 13.5px/1.3 var(--sans,inherit);color:#9a9aa2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .plfd-res>.li .sp{min-width:0;flex:1}
  .plfd-res .tag{text-transform:none!important;letter-spacing:0!important;font:600 12px/1 var(--sans,inherit)!important;padding:4px 8px!important}
  .plfd-none{flex:none;padding:40px 24px;text-align:center;color:#9a9aa2;font:400 15px/1.45 var(--sans,inherit)}
  .plfd-none b{display:block;color:#fff;font-weight:600;font-size:17px;margin-bottom:4px;overflow-wrap:anywhere}
  .plfd-none button{margin-top:16px;height:40px;padding:0 18px;border-radius:999px;border:0;background:#28282d;color:#fff;font:600 15px/1 var(--sans,inherit);width:auto}
  .plfd-ghost{position:fixed;z-index:701;margin:0;pointer-events:none;background:#1f1f23;box-sizing:border-box;display:flex;align-items:center;padding-left:16px;color:#c8c8cd;overflow:hidden}
  .plfd.morph .plfd-f{opacity:0;transition:none}
  @media (hover:hover) and (pointer:fine) and (min-width:700px){
    .plfd-bg{inset:0;background:rgba(0,0,0,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
    .plfd-p{inset:auto;left:50%;top:10vh;width:min(560px,92vw);height:min(620px,80vh);transform:translateX(-50%);background:#141417;border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.06)}
    .plfd-bar{padding:14px 16px 10px}
    .plfd-res{padding-bottom:16px}
    .plfd-res>.li{cursor:pointer}
    .plfd-res>.li:hover{background:#222227!important}
  }`;

  let ov = null, src = null, q = null, res = null, cap = null, busy = false;
  const vv = () => window.visualViewport;

  function fit() {
    if (!ov || desk()) { if (ov) { ov.style.top = ''; ov.style.height = ''; } return; }
    const v = vv(), h = v ? v.height : innerHeight, top = v ? v.offsetTop : 0;
    ov.style.top = top + 'px'; ov.style.height = h + 'px';
    ov.classList.toggle('kb', innerHeight - h > 120); /* keyboard up: no home-bar gap */
  }

  function render() {
    if (!ov) return;
    const v = q.value, t = v.trim();
    let html = '';
    try { html = typeof riderRows === 'function' ? riderRows(v) : ''; } catch (_) { html = ''; }
    res.innerHTML = html;
    const n = res.querySelectorAll('[data-u]').length;
    if (!n) {
      const e = document.createElement('div'); e.className = 'plfd-none';
      e.innerHTML = t ? '<b></b>Try a name, @handle, bike or city.<br><button type="button" data-clr>Clear search</button>'
                      : '<b>No riders yet</b>Riders show here as soon as they join Pitlean.';
      if (t) e.querySelector('b').textContent = 'No riders match “' + t + '”';
      res.innerHTML = ''; res.append(e);
    }
    cap.textContent = !n ? '' : t ? `${n} ${n === 1 ? 'rider matches' : 'riders match'} “${t}”` : `Everyone on Pitlean · ${n} ${n === 1 ? 'rider' : 'riders'}`;
    res.scrollTop = 0;
    ov.querySelector('.plfd-x').hidden = !v;
  }

  /* the button grows into the bar (and shrinks back on close) */
  function morph(from, to, rFrom, done) {
    if (calm() || !rFrom || !rFrom.width) { done && done(); return; }
    const f = ov.querySelector('.plfd-f'), rTo = f.getBoundingClientRect();
    const a = from === 'src' ? rFrom : rTo, b = from === 'src' ? rTo : rFrom;
    const g = document.createElement('div'); g.className = 'plfd-ghost'; g.innerHTML = ICS;
    const rs = src && src.isConnected ? getComputedStyle(src).borderRadius : '16px';
    const ra = from === 'src' ? rs : '16px', rb = from === 'src' ? '16px' : rs;
    document.body.append(g);
    ov.classList.add('morph');
    const k = r => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const an = g.animate([{ ...k(a), borderRadius: ra }, { ...k(b), borderRadius: rb }], { duration: DUR, easing: EASE, fill: 'forwards' });
    an.onfinish = an.oncancel = () => { g.remove(); ov && ov.classList.remove('morph'); done && done(); };
  }

  function wire() {
    q.addEventListener('input', render);
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } });
    ov.querySelector('.plfd-x').onclick = () => { q.value = ''; render(); q.focus({ preventScroll: true }); };
    ov.querySelector('.plfd-c').onclick = () => close();
    ov.querySelector('.plfd-bg').onclick = () => close();
    res.addEventListener('click', e => {
      if (e.target.closest('[data-clr]')) { q.value = ''; render(); q.focus({ preventScroll: true }); return; }
      const t = e.target.closest('[data-u]'); if (!t) return;
      const id = t.dataset.u; close(true);
      if (typeof riderSheet === 'function') setTimeout(() => riderSheet(id), 60);
    });
    /* keep the page underneath still; only the list scrolls */
    ov.addEventListener('touchmove', e => { if (!e.target.closest('.plfd-res')) e.preventDefault(); }, { passive: false });
    if (vv()) { vv().addEventListener('resize', fit); vv().addEventListener('scroll', fit); }
    addEventListener('resize', fit);
  }

  function open(from) {
    if (ov || busy) return;
    if (!document.getElementById('plfdCss')) { const st = document.createElement('style'); st.id = 'plfdCss'; st.textContent = css; document.head.append(st); }
    src = from || null;
    const rS = src && src.isConnected ? src.getBoundingClientRect() : null;
    ov = document.createElement('div'); ov.className = 'plfd'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Find riders');
    ov.innerHTML = `<div class="plfd-bg"></div><div class="plfd-p">
      <div class="plfd-bar"><label class="plfd-f">${ICS}<input type="search" placeholder="Name, bike or city" aria-label="Search riders" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button type="button" class="plfd-x" aria-label="Clear search" hidden><i>${ICX}</i></button></label><button type="button" class="plfd-c">Cancel</button></div>
      <div class="plfd-cap" aria-live="polite"></div>
      <div class="plfd-res" role="list" data-scroll></div></div>`;
    document.body.append(ov);
    q = ov.querySelector('input'); res = ov.querySelector('.plfd-res'); cap = ov.querySelector('.plfd-cap');
    fit(); render(); wire();
    /* focus inside the tap so the phone keyboard comes up straight away */
    try { q.focus({ preventScroll: true }); } catch (_) { q.focus(); }
    if (!calm()) {
      const o = { duration: 220, easing: 'ease-out', fill: 'backwards' };
      ov.querySelector('.plfd-bg').animate([{ opacity: 0 }, { opacity: 1 }], o);
      if (desk()) ov.querySelector('.plfd-p').animate([{ opacity: 0, transform: 'translateX(-50%) scale(.98)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 260, easing: EASE });
      ov.querySelector('.plfd-c').animate([{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 90, easing: EASE, fill: 'backwards' });
      [cap, res].forEach(el => el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 140, easing: EASE, fill: 'backwards' }));
      if (!desk()) morph('src', 'bar', rS);
    }
  }

  function teardown() {
    if (!ov) return; const o = ov; ov = null; busy = false;
    o.remove();
    if (vv()) { vv().removeEventListener('resize', fit); vv().removeEventListener('scroll', fit); }
    removeEventListener('resize', fit);
  }

  /* fast = a result was picked: fade out at once instead of shrinking back into the button */
  function close(fast) {
    if (!ov || busy) return; busy = true;
    try { q.blur(); } catch (_) {}
    const back = src && src.isConnected && !fast && desk() === false ? src.getBoundingClientRect() : null;
    const s = src;
    if (calm()) { teardown(); return; }
    const d = fast ? 150 : 240;
    ov.querySelector('.plfd-bg').animate([{ opacity: 1 }, { opacity: 0 }], { duration: d, easing: 'ease-in', fill: 'forwards' });
    [ov.querySelector('.plfd-c'), cap, res].forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fast ? 120 : 160, fill: 'forwards' }));
    if (desk()) ov.querySelector('.plfd-p').animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-50%) scale(.98)' }], { duration: d, easing: 'ease-in', fill: 'forwards' });
    if (back && back.width) { ov.querySelector('.plfd-f').style.opacity = '0'; morph('bar', 'src', back, teardown); }
    else setTimeout(teardown, d);
    if (desk() && s && s.isConnected) try { s.focus({ preventScroll: true }); } catch (_) {}
  }

  document.addEventListener('keydown', e => { if (ov && e.key === 'Escape') { e.preventDefault(); close(); } });
  /* "Show on map" inside a result: drop the search first, the page's own handler does the rest */
  addEventListener('click', e => { if (ov && e.target.closest && e.target.closest('.plfd [data-smap]')) teardown(); }, true);

  window.PLFind = { open, close: () => close(), isOpen: () => !!ov };
  window.PLKS = { close: () => close(true) };
})();

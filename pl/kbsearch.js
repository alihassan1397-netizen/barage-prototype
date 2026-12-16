/* Pitlean: rider search on phones. When a rider search box is tapped, the search bar sits right above
   the keyboard and the results show above it (best match closest to the bar), so nothing hides under the keyboard.
   It mirrors the page's own search box and list, so tapping a result does exactly what it did before. */
(function () {
  'use strict';
  const SEL = '.rsearch input#lq, .rsearch input#rq';
  const touch = () => matchMedia('(pointer:coarse)').matches;
  let ov = null, src = null, list = null, mo = null;
  const css = `
  .plks{position:fixed;left:0;right:0;top:0;height:100%;z-index:700;background:#060608;box-shadow:0 0 0 200vmax #060608;display:flex;flex-direction:column;
    -webkit-tap-highlight-color:transparent;animation:plksI .18s ease-out}
  @keyframes plksI{from{opacity:0}}
  .plks .res{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column-reverse;padding:calc(10px + env(safe-area-inset-top)) 12px 6px;gap:6px;overscroll-behavior:contain}
  .plks .res>.li,.plks .res>button,.plks .res>div{flex:none}
  .plks .res .empty{text-align:center;color:var(--mut,#9b9ba3);padding:20px}
  .plks .plkb{flex:none;position:static;width:auto;height:auto;margin:0;display:flex;gap:8px;align-items:center;padding:8px 12px max(10px,env(safe-area-inset-bottom));box-sizing:border-box;background:rgba(14,14,16,.98);border-top:1px solid rgba(255,255,255,.08)}
  .plks.kb .plkb{padding-bottom:10px}
  .plks .plkb label{flex:1;margin:0;min-width:0;display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.08);border-radius:14px;padding:0 12px;height:44px;color:var(--mut,#9b9ba3)}
  .plks .plkb input{flex:1;min-width:0;background:none;border:0;outline:0;color:var(--ink,#f4f4f5);font:16px/1.2 inherit;height:100%}
  .plks .plkb button{flex:none;width:auto;min-width:0;height:auto;box-shadow:none;background:none;border:0;color:var(--acc,#ff2d3d);font:600 16px/1 inherit;padding:10px 4px}`;

  function fit() {
    if (!ov) return; const vv = window.visualViewport;
    const h = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0;
    ov.style.top = top + 'px'; ov.style.height = h + 'px';
    /* keyboard up = no home-bar gap under the search bar (Ali 18:46Z Dec 15) */
    ov.classList.toggle('kb', innerHeight - h > 120);
  }
  function copy() {
    if (!ov || !list) return; const res = ov.querySelector('.res');
    const items = [...list.children].map(n => n.cloneNode(true));
    res.innerHTML = ''; items.reverse().forEach(n => res.append(n)); /* first result sits right above the bar */
    res.scrollTop = res.scrollHeight;
  }
  function close() {
    if (!ov) return; const o = ov; ov = null; mo && mo.disconnect(); mo = null;
    o.remove(); document.removeEventListener('scroll', fit, true);
    if (window.visualViewport) { visualViewport.removeEventListener('resize', fit); visualViewport.removeEventListener('scroll', fit); }
  }
  function open(inp) {
    src = inp; list = inp.closest('.rsearch') && (inp.closest('.rsearch').parentElement.querySelector('#lqL,#rList')); if (!list) return;
    ov = document.createElement('div'); ov.className = 'plks';
    ov.innerHTML = `<div class="res" role="listbox" data-scroll></div><div class="plkb"><label><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" autocomplete="off" enterkeyhint="search"></label><button type="button">Cancel</button></div>`;
    document.body.append(ov);
    const q = ov.querySelector('input'); q.placeholder = inp.placeholder || 'Search riders'; q.value = inp.value;
    q.focus({ preventScroll: true }); try { q.setSelectionRange(q.value.length, q.value.length); } catch (_) {}
    q.addEventListener('input', () => { src.value = q.value; src.dispatchEvent(new Event('input', { bubbles: true })); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } });
    ov.querySelector('.plkb button').onclick = close;
    ov.querySelector('.res').addEventListener('click', e => {
      const t = e.target.closest('[data-u],[data-dm],[data-id],button,.li'); if (!t) { if (e.target.classList.contains('res')) close(); return; }
      const key = ['data-u', 'data-dm', 'data-id'].find(k => t.hasAttribute(k));
      const orig = key ? list.querySelector(`[${key}="${CSS.escape(t.getAttribute(key))}"]`) : null;
      close(); if (orig) orig.click();
    });
    mo = new MutationObserver(copy); mo.observe(list, { childList: true, subtree: true });
    copy(); fit();
    if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
  }
  document.addEventListener('focusin', e => {
    const t = e.target; if (ov || !touch() || !t.matches || !t.matches(SEL)) return;
    const st = document.createElement('style'); if (!document.getElementById('plksCss')) { st.id = 'plksCss'; st.textContent = css; document.head.append(st); }
    open(t); t.blur();
  });
  /* the page might open a sheet that replaces the list; close if the list went away */
  setInterval(() => { if (ov && list && !list.isConnected) close(); }, 500);
  window.PLKS = { close };
})();

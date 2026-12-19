/* Pitlean UI v2 helpers (Ali's mockups, 16 Dec 2026): line icons, the logo top bar, and full-screen sub pages that
   slide in from the right and close with Back or a swipe from the left edge (iOS style). Used by index.html. */
(function () {
  const sv = (d, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.8}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    back: sv('<path d="M15 5l-7 7 7 7"/>', 2.2),
    chev: sv('<path d="M9 6l6 6-6 6"/>', 2.2),
    down: sv('<path d="M6 9l6 6 6-6"/>', 2.2),
    left: sv('<path d="M14.5 6l-6 6 6 6"/>', 2),
    right: sv('<path d="M9.5 6l6 6-6 6"/>', 2),
    sliders: sv('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/><path d="M4 12h16"/>'),
    bell: sv('<path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>', 2),
    compose: sv('<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M8 21l3-4M12 8v5M9.5 10.5h5"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', 2),
    flag: sv('<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>'),
    users: sv('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.2a3 3 0 010 5.6M17.5 14.3c1.7.6 2.8 2.2 3.1 4.7"/>'),
    target: sv('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>'),
    wrench: sv('<path d="M14.5 4.5a4.5 4.5 0 00-5.8 5.8L3.5 15.5a2.1 2.1 0 003 3l5.2-5.2a4.5 4.5 0 005.8-5.8l-2.7 2.7-2.6-.6-.6-2.6z"/>'),
    clock: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    eye: sv('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>'),
    shield: sv('<path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z"/>'),
    rides: sv('<path d="M17 7H8.5a3.5 3.5 0 000 7h7a3.5 3.5 0 010 7H6"/>', 2),
    cam: sv('<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>'),
    fuel: sv('<path d="M5 20V5.5A1.5 1.5 0 016.5 4h6A1.5 1.5 0 0114 5.5V20M3.5 20h12M5 10h9M14 9l3 2.5V17a1.5 1.5 0 003 0V9l-2.5-2.5"/>'),
    dots: sv('<circle cx="6" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="18" cy="12" r=".9" fill="currentColor"/>', 1.6),
    full: sv('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', 2),
    send: sv('<path d="M5 19L19 5M9 5h10v10"/>', 2),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.2),
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>', 2),
    pin: sv('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
    share: sv('<path d="M12 3.5v11M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>'),
    trophy: sv('<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5v1.5A3.5 3.5 0 008.3 11M16 6h3v1.5a3.5 3.5 0 01-3.3 3.5M12 13v4M8.5 20h7M10 17h4"/>')
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* top bar of a tab: logo + name on the left, round icon buttons on the right */
  function top(name, btns) {
    return `<div class="ubar"><img class="lg" src="icons/icon-192.png?v=3" alt=""><b>${esc(name)}</b><span class="sp"></span>${(btns || []).map(b => `<button class="ib" type="button" id="${b.id}" aria-label="${esc(b.label)}">${I[b.ico] || ''}${b.dot ? '<i class="dt"></i>' : ''}</button>`).join('')}</div>`;
  }
  /* top bar of a sub page: back chevron + where Back goes */
  function backBar(name, btns) {
    return `<div class="ubar"><button class="back" type="button" data-uback>${I.back}<span>${esc(name)}</span></button><span class="sp"></span>${(btns || []).map(b => `<button class="ib" type="button" id="${b.id}" aria-label="${esc(b.label)}">${I[b.ico] || ''}</button>`).join('')}</div>`;
  }
  /* rows inside one card: {t, v, ico, id, k, sw (true/false = a switch row), note} */
  const rowsHTML = L => `<div class="urows">${L.map(r => r.sw != null
    ? `<div class="urow sw-row"${r.id ? ` id="${r.id}"` : ''}>${r.ico ? I[r.ico] : ''}<b>${esc(r.t)}</b><span></span><button class="sw" type="button" role="switch" aria-checked="${r.sw ? 'true' : 'false'}" aria-label="${esc(r.t)}"${r.k ? ` data-k="${esc(r.k)}"` : ''}></button>${r.note ? `<p class="unote">${esc(r.note)}</p>` : ''}</div>`
    : `<button class="urow" type="button"${r.id ? ` id="${r.id}"` : ''}${r.k ? ` data-k="${esc(r.k)}"` : ''}>${r.ico ? I[r.ico] : ''}<b>${esc(r.t)}</b><span>${r.v == null ? '' : r.v}</span><i>${I.chev}</i></button>`).join('')}</div>`;

  /* full-screen sub pages, stacked; each closes on Back, on swipe from the left edge, or on UI.close() */
  const stack = [];
  function page(html, o) {
    o = o || {};
    /* a page opened with a key exists once: pressing its button again brings it back to the top, or closes it with
       o.toggle (Ali 10:14Z Dec 17: Alerts kept stacking notification pages) */
    if (o.key) { const ex = stack.find(r => r.o.key === o.key && !r.closing); if (ex) { stack.slice(stack.indexOf(ex) + 1).reverse().forEach(close); if (o.toggle) close(ex); return ex; } }
    const dim = document.createElement('div'); dim.className = 'upgdim' + (o.bar === false ? '' : ' wbar');
    const el = document.createElement('section'); el.className = 'upg' + (o.bar === false ? '' : ' wbar') + (o.cls ? ' ' + o.cls : ''); el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="in uin">${html}</div>`;
    document.body.append(dim, el);
    const rec = { el, dim, o };
    stack.push(rec);
    el.querySelectorAll('[data-uback]').forEach(b => b.onclick = () => close(rec));
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('on'); dim.classList.add('on'); }));
    edge(rec);
    o.wire && o.wire(el, rec);
    return rec;
  }
  function close(rec) {
    rec = rec || stack[stack.length - 1]; if (!rec || rec.closing) return;
    rec.closing = 1; const i = stack.indexOf(rec); if (i >= 0) stack.splice(i, 1);
    rec.el.classList.remove('drag'); rec.el.style.transform = ''; rec.el.classList.remove('on'); rec.dim.classList.remove('on'); rec.dim.style.opacity = '';
    rec.o.onClose && rec.o.onClose();
    setTimeout(() => { rec.el.remove(); rec.dim.remove(); }, reduce() ? 0 : 480);
  }
  function closeAll() { [...stack].reverse().forEach(close); }
  /* swipe right anywhere on the page (Ali 05:05Z), or only from the left edge when the page has a tab row (Ali Dec 17): the page follows the finger, past a third (or a flick) it closes */
  function edge(rec) {
    const el = rec.el; let st = null;
    el.addEventListener('touchstart', e => { e.stopPropagation(); st = null; const t = e.touches[0]; if (t.clientX > 28 && window.tabRowIn && tabRowIn(el)) return; /* pages with a tab row: back only from the left edge, side swipes switch tabs */ if (e.touches.length > 1 || e.target.closest('input,select,textarea,canvas,.mapc,.rmini,.hmap,.admap,.chips,.phrow,[data-noswipe]')) return; st = { x: t.clientX, y: t.clientY, t: performance.now(), on: false, lx: 0, lt: performance.now(), v: 0 }; }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (!st) return; const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
      if (!st.on) { if (dx > 10 && dx > Math.abs(dy) * 1.2) { st.on = true; el.classList.add('drag'); } else if (rec.o.down && dy > 10 && dy > Math.abs(dx) * 1.2 && el.scrollTop <= 0) { st.on = 'y'; el.classList.add('drag'); } else if (Math.abs(dy) > 10) { st = null; return; } else return; }
      e.preventDefault(); const vert = st.on === 'y', x = Math.max(0, vert ? dy : dx), now = performance.now(); if (now > st.lt) { st.v = (x - st.lx) / (now - st.lt); st.lx = x; st.lt = now; } el.style.transform = vert ? `translateY(${x}px)` : `translateX(${x}px)`; rec.dim.style.opacity = String(.5 * (1 - x / (vert ? innerHeight : innerWidth)));
    }, { passive: false });
    const end = e => {
      if (!st) return; const s = st; st = null; if (!s.on) return; const vert = s.on === 'y', D = vert ? innerHeight : innerWidth, dx = Math.max(0, vert ? e.changedTouches[0].clientY - s.y : e.changedTouches[0].clientX - s.x), v = performance.now() - s.lt < 80 ? s.v : 0;
      el.classList.remove('drag'); rec.dim.style.opacity = '';
      /* iOS-style finish: past ~40% or a rightward flick closes, a leftward flick or short drag springs back; speed follows the throw */
      const shut = v > .35 || (dx > D * (vert ? .25 : .4) && v > -.2);
      const rest = shut ? D - dx : dx, ms = Math.round(Math.max(160, Math.min(340, rest / Math.max(1.4, Math.abs(v)))));
      el.style.transition = rec.dim.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.25,1),opacity ${ms}ms linear`;
      setTimeout(() => { el.style.transition = rec.dim.style.transition = ''; }, ms + 30);
      if (shut && vert) { el.style.transform = `translateY(${D}px)`; rec.dim.style.opacity = '0'; setTimeout(() => { el.style.visibility = 'hidden'; close(rec); }, ms); }
      else if (shut) close(rec); else el.style.transform = '';
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  }
  /* numbers that count up once (ease out), used on big stats */
  function countUp(root) {
    if (reduce()) return;
    (root || document).querySelectorAll('[data-cu]').forEach(n => {
      const to = parseFloat(n.dataset.cu); if (!isFinite(to) || to <= 0) return; const dec = +(n.dataset.cd || 0), t0 = performance.now(), D = 900;
      const f = t => { const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); n.textContent = (to * e).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); if (k < 1) requestAnimationFrame(f); };
      n.textContent = '0'; requestAnimationFrame(f);
    });
  }
  window.UI = { I, top, backBar, rows: rowsHTML, page, close, closeAll, countUp, get open() { return stack.length; }, esc };
})();

/* Date/time boxes: on iPhone a styled date box only opened when the tiny date text itself was touched.
   Make a tap anywhere on the box (or its field) open the picker. */
(function(){
  const sel='input[type=date],input[type=time],input[type=datetime-local],input[type=month]';
  document.addEventListener('click',e=>{
    const t=e.target; if(!t||!t.closest) return;
    const i=t.closest(sel); /* label taps already forward to the box */
    if(!i||i.disabled||i.readOnly) return;
    try{ i.focus({preventScroll:true}); }catch(_){ }
    if(typeof i.showPicker==='function'){ try{ i.showPicker(); }catch(_){ } }
  },true);
})();

/* docktop (Ali 18:47Z Dec 17): pages that keep the bottom bar end exactly at the top of the bar, or of the LIVE MAP box when it pops
   up above the bar with live riders, measured on the real screen so it is right on every iPhone. */
(function () {
  let raf = 0, until = 0;
  const upd = () => {
    const d = document.getElementById('dock'); if (!d) return;
    const dt = d.getBoundingClientRect().top, b = d.querySelector('.drow .dlv');
    let top = dt; if (b && b.offsetWidth) { const bt = b.getBoundingClientRect().top; if (bt < top) top = bt; }
    const r = document.documentElement.style;
    r.setProperty('--pgb', Math.max(0, Math.round(innerHeight - top)) + 'px');
    r.setProperty('--pgband', Math.max(0, Math.round(dt - top)) + 'px');
  };
  /* while the box grows or shrinks (about 0.55 s), follow it every frame */
  const follow = () => { until = performance.now() + 800; if (raf) return; const f = () => { upd(); raf = performance.now() < until ? requestAnimationFrame(f) : 0; }; raf = requestAnimationFrame(f); };
  const go = () => {
    const d = document.getElementById('dock'); if (!d) return; upd();
    new MutationObserver(follow).observe(d, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    if (window.ResizeObserver) new ResizeObserver(follow).observe(d);
    d.addEventListener('transitionend', upd, true);
    addEventListener('resize', follow); setTimeout(upd, 600); setTimeout(upd, 2000);
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
})();


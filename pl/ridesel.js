/* Pitlean My rides: press and hold a ride card to select it (Ali 08:53Z Dec 19).
   Works like the Chats list select (pl/chatsel.js): holding a ride card (day cards or the All rides grid)
   turns on select mode, round checks slide in, more rides can be tapped to add them (also on other days of
   the week strip), and a red Delete bar replaces the dock. Delete always asks first, then removes the rides
   from the account the same way as the single Delete ride (S.ridesGone + PLR.drop for pub_rides).
   index.html gives the ride list (plRideIds) and the bulk delete (plRideDelMany). */
(function () {
  'use strict';
  const HOLD_MS = 450;
  const CARD = '#v-rides .pfpn[data-k="mine"] [data-r]';
  let on = false, eat = false, st = null;
  const sel = new Set();

  const css = `
  #v-rides .pfpn[data-k="mine"] [data-r]{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #v-rides .wkc{position:relative}
  #v-rides .wkc.held,#v-rides .rc.held{transform:scale(.97)}
  #v-rides .rsk{position:absolute;top:10px;left:10px;z-index:4;width:28px;height:28px;border-radius:50%;box-sizing:border-box;border:2px solid rgba(255,255,255,.85);background:rgba(0,0,0,.5);display:grid;place-items:center;color:#fff;opacity:0;transform:scale(.5);transition:transform .25s cubic-bezier(.22,1.4,.36,1),opacity .2s,background .15s;pointer-events:none}
  #v-rides .rsk svg{width:16px;height:16px;opacity:0;transform:scale(.4);transition:transform .22s cubic-bezier(.22,1.4,.36,1),opacity .15s}
  #v-rides.prsel .rsk{opacity:1;transform:none}
  #v-rides.prsel .pk .rsk{background:var(--acc);border-color:var(--acc);color:var(--on-acc,#fff)}
  #v-rides.prsel .pk .rsk svg{opacity:1;transform:none}
  #v-rides.prsel .wkc.pk,#v-rides.prsel .rc.pk{box-shadow:inset 0 0 0 2px var(--acc)}
  #v-rides .rselbar{display:none!important}
  #v-rides .rsh{display:none;align-items:center;gap:10px;width:100%}
  #v-rides .rsh b{flex:1;font:700 26px/1.1 var(--sans,system-ui);letter-spacing:-.03em;color:var(--ink,#fff)}
  #v-rides .rsh button{background:rgba(255,255,255,.1);border:0;color:#fff;font:600 15px/1 var(--sans,system-ui);padding:11px 16px;border-radius:999px}
  #v-rides .rsh button.dn2{background:#fff;color:#0b0b0d}
  #v-rides.prsel .rhd>h1,#v-rides.prsel .rhd>.rbwrap{display:none!important}
  #v-rides.prsel .rhd .rsh{display:flex}
  #v-rides.prsel .rhd{min-height:44px}
  #v-rides .rsall{display:flex;align-items:center;gap:8px;margin:2px 0 12px;color:#a6a6ad;font:500 14px/1.2 var(--sans,system-ui)}
  #v-rides .rsall button{margin-left:auto;background:rgba(255,255,255,.1);border:0;color:#fff;font:600 14px/1 var(--sans,system-ui);padding:9px 14px;border-radius:999px}
  html.prsel .dock,html.prsel #recBtn,html.prsel .botfade{opacity:0!important;transform:translateY(28px)!important;pointer-events:none!important;transition:opacity .2s,transform .25s!important}
  .prsb{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 12px);width:min(calc(100% - 24px),440px);display:flex;padding:6px;border-radius:30px;z-index:60;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.02)),rgba(22,22,26,.82);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.14);transform:translate(-50%,140%);opacity:0;transition:transform .32s cubic-bezier(.22,1,.36,1),opacity .2s;pointer-events:none}
  html.prsel .prsb{transform:translate(-50%,0);opacity:1;pointer-events:auto}
  .prsb button{flex:1;display:flex;align-items:center;justify-content:center;gap:9px;padding:15px 10px;background:#ff3b52;border:0;border-radius:24px;color:#fff;font:700 16px/1 var(--sans,system-ui);transition:opacity .15s,transform .15s}
  .prsb button:active{transform:scale(.97)}
  .prsb button svg{width:22px;height:22px}
  .prsb button:disabled{opacity:.35;background:rgba(255,255,255,.12)}`;

  const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    ck: sv('<path d="M5 12.5l4.2 4.2L19 7"/>').replace('stroke-width="2"', 'stroke-width="3"'),
    del: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>')
  };
  const haptic = k => { try { window.plHaptic && plHaptic(k || 'light'); } catch (_) {} };
  const allIds = () => (window.plRideIds ? plRideIds() : []);
  const cards = () => [...document.querySelectorAll(CARD)];
  const view = () => document.getElementById('v-rides');
  const rides = n => `${n} ride${n === 1 ? '' : 's'}`;

  function bar() {
    let b = document.getElementById('plRideSelBar'); if (b) return b;
    b = document.createElement('div'); b.className = 'prsb'; b.id = 'plRideSelBar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Selected rides');
    document.body.append(b);
    b.addEventListener('click', e => { const t = e.target.closest('button[data-a="del"]'); if (t && !t.disabled) del(); });
    return b;
  }
  function drawBar() {
    const n = sel.size;
    bar().innerHTML = `<button type="button" data-a="del"${n ? '' : ' disabled'}>${IC.del}<span>${n ? `Delete ${rides(n)}` : 'Delete'}</span></button>`;
    const h = document.querySelector('#v-rides .rsh b'); if (h) h.textContent = n ? `${n} selected` : 'Select rides';
    const a = document.querySelector('#v-rides .rsh [data-x="all"]'); if (a) a.textContent = n && n === allIds().length ? 'None' : 'All';
  }

  function enter(id) {
    on = true; sel.clear(); if (id) sel.add(id);
    document.documentElement.classList.add('prsel');
    paint(); haptic('medium');
  }
  function exit() {
    if (!on) return;
    on = false; sel.clear();
    document.documentElement.classList.remove('prsel');
    paint();
  }
  function toggle(id) { sel.has(id) ? sel.delete(id) : sel.add(id); haptic('selection'); paint(); }

  /* real rides: always ask first */
  function del() {
    const L = [...sel], n = L.length; if (!n) return;
    haptic('warning');
    const go = () => { exit(); window.plRideDelMany && plRideDelMany(L); };
    if (typeof ask === 'function') ask(`Delete ${rides(n)}? ${n > 1 ? 'They are' : 'It is'} removed from your account and can't be brought back.`, `Delete ${rides(n)}`, go);
    else if (confirm(`Delete ${rides(n)}?`)) go();
  }

  /* draw the checks, the header and the bar onto the cards rRides / drawDay just built */
  function paint() {
    const v = view(); if (!v) return;
    const hd = v.querySelector('.rhd');
    if (hd && !hd.querySelector('.rsh')) {
      const c = document.createElement('div'); c.className = 'rsh';
      c.innerHTML = '<b>1 selected</b><button type="button" data-x="all">All</button><button type="button" class="dn2" data-x="done">Done</button>';
      c.addEventListener('click', e => { const t = e.target.closest('[data-x]'); if (!t) return; if (t.dataset.x === 'done') exit(); else { const all = allIds(); if (sel.size === all.length) sel.clear(); else all.forEach(id => sel.add(id)); haptic('selection'); paint(); } });
      hd.append(c);
    }
    /* the old Select row in All rides becomes a hint + Select button that starts this mode */
    const old = v.querySelector('.rselbar');
    if (old && !v.querySelector('.rsall')) {
      const n = allIds().length, r = document.createElement('div'); r.className = 'rsall';
      r.innerHTML = `<span>${rides(n)} · hold a ride to select</span><button type="button">Select</button>`;
      r.querySelector('button').onclick = () => on ? exit() : enter();
      old.after(r);
    }
    v.classList.toggle('prsel', on);
    cards().forEach(c => {
      const id = c.dataset.r;
      if (!c.querySelector('.rsk')) c.insertAdjacentHTML('afterbegin', `<span class="rsk" aria-hidden="true">${IC.ck}</span>`);
      c.classList.toggle('pk', on && sel.has(id));
      if (on) c.setAttribute('aria-pressed', String(sel.has(id))); else c.removeAttribute('aria-pressed');
    });
    if (on) {
      const have = new Set(allIds()); [...sel].forEach(id => have.has(id) || sel.delete(id)); /* deleted elsewhere / filtered out */
      drawBar();
    }
  }

  /* hold to select; in select mode a tap toggles instead of opening the ride */
  document.addEventListener('pointerdown', e => {
    const c = e.target.closest && e.target.closest(CARD); if (!c || (e.button && e.button !== 0)) { eat = false; return; }
    eat = false; if (on) return; const id = c.dataset.r;
    st = { x: e.clientX, y: e.clientY, c, t: setTimeout(() => { c.classList.remove('held'); eat = true; st = null; enter(id); }, HOLD_MS) };
    c.classList.add('held');
  }, true);
  const cancel = () => { if (!st) return; clearTimeout(st.t); st.c.classList.remove('held'); st = null; };
  document.addEventListener('pointermove', e => { if (st && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 9) cancel(); }, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('scroll', cancel, true);
  document.addEventListener('contextmenu', e => {
    const c = e.target.closest && e.target.closest(CARD); if (!c) return;
    e.preventDefault(); if (st) return; if (!on) { eat = true; enter(c.dataset.r); } /* right-click on a computer */
  }, true);
  document.addEventListener('click', e => {
    if (!e.isTrusted) return; /* plHaptic clicks a hidden switch; that must not count as the tap */
    const c = e.target.closest && e.target.closest(CARD); if (!c) return;
    if (eat) { eat = false; e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (on) { e.stopImmediatePropagation(); e.preventDefault(); toggle(c.dataset.r); }
  }, true);
  /* leaving My rides (other tab, Group rides / Clubs, Escape) ends select mode */
  document.addEventListener('click', e => { if (on && e.target.closest && e.target.closest('#dock [data-v], #v-rides [data-rk]')) exit(); }, true);
  document.addEventListener('keydown', e => { if (on && e.key === 'Escape') exit(); });
  setInterval(() => { const v = view(); if (on && (!v || !v.offsetParent || v.classList.contains('rnm'))) exit(); }, 800);

  const s0 = document.createElement('style'); s0.textContent = css; document.head.append(s0);
  window.PLRSEL = { paint, active: () => on, enter, exit };
})();

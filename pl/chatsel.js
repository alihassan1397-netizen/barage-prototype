/* Pitlean Chats list: press and hold a chat to select it (Ali Dec 19).
   Holding a chat row turns on select mode: round checks slide in, more chats can be tapped to add them,
   and an action bar replaces the dock with Pin, Read / Unread, Mute and Delete.
   Pinned chats (S.me.dmPin) stay at the top of the list with a small pin.
   "Unread" (S.me.dmUnr) keeps a dot on the chat until you open it, also after a reload.
   Mute uses the same list as the chat menu (S.me.dmMute). Delete clears only your copy (PLC.clear). */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const S = () => X().S || {};
  const HOLD_MS = 450;
  let on = false, eat = false, delArm = 0, delT = 0;
  const sel = new Set();

  const css = `
  #dmLst.noan .dmr{animation:none!important}
  #v-chats .dmr{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;position:relative;transition:transform .18s cubic-bezier(.22,1,.36,1),background .18s}
  #v-chats .dmr.held{transform:scale(.97);background:rgba(255,255,255,.06)}
  #v-chats .dmr .sck{flex:none;width:0;height:26px;margin-right:-16px;border-radius:50%;overflow:hidden;opacity:0;transition:width .25s cubic-bezier(.22,1,.36,1),margin .25s cubic-bezier(.22,1,.36,1),opacity .2s;box-sizing:border-box;border:2px solid rgba(255,255,255,.35);display:grid;place-items:center;color:#fff}
  #v-chats .dmr .sck svg{width:15px;height:15px;opacity:0;transform:scale(.4);transition:transform .22s cubic-bezier(.22,1.4,.36,1),opacity .15s}
  #v-chats.plsel .dmr .sck{width:26px;margin-right:0;opacity:1}
  #v-chats.plsel .dmr.pk .sck{background:var(--acc);border-color:var(--acc);color:var(--on-acc,#fff)}
  #v-chats.plsel .dmr.pk .sck svg{opacity:1;transform:none}
  #v-chats.plsel .dmr.pk{background:rgba(255,255,255,.05)}
  #v-chats .dmr .pinx{display:inline-flex;width:15px;height:15px;color:#a6a6ad;margin-left:6px;flex:none;align-self:center}
  #v-chats .dmr .mutx{display:inline-flex;width:15px;height:15px;color:#a6a6ad;margin-left:6px;flex:none;align-self:center}
  #v-chats .dmr .dl i.udot{min-width:14px!important;width:14px!important;height:14px!important;padding:0!important;border-radius:50%!important;background:#ff3b52!important}
  #v-chats .csh{display:none;align-items:center;gap:10px;width:100%}
  #v-chats .csh b{flex:1;font:700 26px/1.1 var(--sans,system-ui);letter-spacing:-.03em;color:var(--ink,#fff)}
  #v-chats .csh button{background:rgba(255,255,255,.1);border:0;color:#fff;font:600 15px/1 var(--sans,system-ui);padding:11px 16px;border-radius:999px}
  #v-chats .csh button.dn2{background:#fff;color:#0b0b0d}
  #v-chats.plsel .chhd>h1,#v-chats.plsel .chhd>.dmnew2{display:none!important}
  #v-chats.plsel .chhd .csh{display:flex}
  #v-chats.plsel .chhd{min-height:44px}
  html.plsel .dock,html.plsel #recBtn,html.plsel .botfade{opacity:0!important;transform:translateY(28px)!important;pointer-events:none!important;transition:opacity .2s,transform .25s!important}
  .plsb{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 12px);width:min(calc(100% - 24px),440px);display:flex;padding:6px;gap:4px;border-radius:30px;z-index:60;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.02)),rgba(22,22,26,.82);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.14);transform:translate(-50%,140%);opacity:0;transition:transform .32s cubic-bezier(.22,1,.36,1),opacity .2s;pointer-events:none}
  html.plsel .plsb{transform:translate(-50%,0);opacity:1;pointer-events:auto}
  .plsb button{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 2px 9px;background:none;border:0;border-radius:24px;color:#fff;font:600 12.5px/1 var(--sans,system-ui);min-width:0;transition:opacity .15s,background .15s}
  .plsb button:active{background:rgba(255,255,255,.08)}
  .plsb button svg{width:24px;height:24px}
  .plsb button svg.hb{width:30px;height:24px;color:#62d2ff;filter:drop-shadow(0 0 4px rgba(98,210,255,.65));overflow:visible}
  .plsb button svg.udt{filter:drop-shadow(0 0 5px rgba(255,59,82,.55))}
  .plsb button.red{color:#ff4d63}
  .plsb button.arm{background:#ff3b52;color:#fff}
  .plsb button:disabled{opacity:.35}`;

  const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    ck: sv('<path d="M5 12.5l4.2 4.2L19 7"/>').replace('stroke-width="2"', 'stroke-width="3"'),
    pin: sv('<path d="M15 3l6 6-3 1-4 4 1 5-2 2-4.5-4.5L4 21l-1-1 4.5-4.5L3 11l2-2 5 1 4-4z"/>'),
    unpin: sv('<path d="M15 3l6 6-3 1-1.5 1.5M12.5 9.5 14 6M10 10 5 9l-2 2 4.5 4.5L3 20l1 1 4.5-4.5L13 21l2-2-1-5"/><path d="M3 3l18 18"/>'),
    /* Ali 08:17Z Dec 19: same headlight as the message ticks (pl/ticks.js): blue high beam = read; unread is just a red circle */
    read: '<svg class="hb" viewBox="0 0 15 12" fill="none"><path d="M9 2.2c3.6 0 5.2 1.7 5.2 3.8S12.6 9.8 9 9.8z" fill="currentColor"/><path d="M6.8 3.2H2M6.8 6H2M6.8 8.8H2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    unread: '<svg class="udt" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="#ff3b52"/></svg>',
    mute: sv('<path d="M6 8a6 6 0 0 1 9.3-5M18 8c0 7 3 8 3 8H8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/><path d="M3 3l18 18"/>'),
    bell: sv('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>'),
    del: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>')
  };
  const small = (s, cls) => s.replace('<svg ', `<svg class="${cls}" `);

  const me = () => { const s = S(); s.me = s.me || {}; return s.me; };
  const list = k => me()[k] || [];
  const pinned = id => list('dmPin').includes(id);
  const muted = id => list('dmMute').includes(id);
  const unr = id => list('dmUnr').includes(id);
  const setIn = (k, id, yes) => { const l = new Set(list(k)); yes ? l.add(id) : l.delete(id); me()[k] = [...l]; };
  const realUnread = id => { const d = S().dm && S().dm[id]; return d ? d.m.filter(m => m.u !== 'me' && m.t > (d.read || 0)).length : 0; }; /* without the forced Unread mark */
  const haptic = k => { try { window.plHaptic && plHaptic(k || 'light'); } catch (_) {} };
  const rows = () => [...document.querySelectorAll('#v-chats [data-dm]')];
  const ids = () => rows().map(r => r.dataset.dm);

  function bar() {
    let b = document.getElementById('plSelBar'); if (b) return b;
    b = document.createElement('div'); b.className = 'plsb'; b.id = 'plSelBar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Selected chats');
    document.body.append(b);
    b.addEventListener('click', e => { const t = e.target.closest('button[data-a]'); if (t && !t.disabled) act(t.dataset.a); });
    return b;
  }
  function drawBar() {
    const b = bar(), L = [...sel], n = L.length;
    const allPin = n && L.every(pinned), anyUnread = L.some(id => realUnread(id) || unr(id)), allMute = n && L.every(muted);
    b.innerHTML = `<button type="button" data-a="pin"${n ? '' : ' disabled'}>${allPin ? IC.unpin : IC.pin}<span>${allPin ? 'Unpin' : 'Pin'}</span></button>
      <button type="button" data-a="read"${n ? '' : ' disabled'}>${anyUnread ? IC.read : IC.unread}<span>${anyUnread ? 'Read' : 'Unread'}</span></button>
      <button type="button" data-a="mute"${n ? '' : ' disabled'}>${allMute ? IC.bell : IC.mute}<span>${allMute ? 'Unmute' : 'Mute'}</span></button>
      <button type="button" data-a="del" class="red${delArm ? ' arm' : ''}"${n ? '' : ' disabled'}>${IC.del}<span>${delArm ? 'Tap again' : 'Delete'}</span></button>`;
    const h = document.querySelector('#v-chats .csh b'); if (h) h.textContent = n ? `${n} selected` : 'Select chats';
    const all = document.querySelector('#v-chats .csh [data-x="all"]'); if (all) all.textContent = n && n === ids().length ? 'None' : 'All';
  }

  function enter(id) {
    on = true; sel.clear(); if (id) sel.add(id); delArm = 0;
    document.documentElement.classList.add('plsel');
    const v = document.getElementById('v-chats'); v && v.classList.add('plsel');
    const q = document.getElementById('dmQ'); q && q.blur();
    paint(); haptic('medium');
  }
  function exit() {
    on = false; sel.clear(); delArm = 0; clearTimeout(delT);
    document.documentElement.classList.remove('plsel');
    const v = document.getElementById('v-chats'); v && v.classList.remove('plsel');
    paint();
  }
  function toggle(id) { sel.has(id) ? sel.delete(id) : sel.add(id); delArm = 0; haptic('selection'); paint(); }

  function act(a) {
    const L = [...sel]; if (!L.length) return;
    if (a === 'pin') { const all = L.every(pinned); L.forEach(id => setIn('dmPin', id, !all)); toast(all ? (L.length > 1 ? 'Chats unpinned' : 'Chat unpinned') : (L.length > 1 ? 'Chats pinned to the top' : 'Chat pinned to the top')); }
    else if (a === 'read') {
      const any = L.some(id => realUnread(id) || unr(id));
      L.forEach(id => { const d = S().dm && S().dm[id]; if (any) { setIn('dmUnr', id, false); if (d) d.read = Date.now(); } else setIn('dmUnr', id, true); });
      if (typeof dmBadge === 'function') dmBadge();
      toast(any ? 'Marked as read' : 'Marked as unread');
    }
    else if (a === 'mute') { const all = L.every(muted); L.forEach(id => setIn('dmMute', id, !all)); toast(all ? 'Notifications on' : 'Notifications muted'); }
    else if (a === 'del') {
      if (!delArm) { delArm = 1; drawBar(); haptic('warning'); clearTimeout(delT); delT = setTimeout(() => { delArm = 0; on && drawBar(); }, 4000); return; }
      L.forEach(id => { setIn('dmPin', id, false); setIn('dmUnr', id, false); if (window.PLC && PLC.clear) PLC.clear(id); else if (S().dm) delete S().dm[id]; });
      toast(L.length > 1 ? `${L.length} chats deleted` : 'Chat deleted');
    }
    haptic('light'); save(); exit(); if (typeof rChats === 'function') rChats(); if (typeof dmBadge === 'function') dmBadge();
  }

  /* draw checks, pin/mute icons, unread dots and the select header onto the rows rChats just built */
  function paint() {
    const v = document.getElementById('v-chats'); if (!v) return;
    const hd = v.querySelector('.chhd');
    if (hd && !hd.querySelector('.csh')) {
      const c = document.createElement('div'); c.className = 'csh';
      c.innerHTML = '<b>1 selected</b><button type="button" data-x="all">All</button><button type="button" class="dn2" data-x="done">Done</button>';
      c.addEventListener('click', e => { const t = e.target.closest('[data-x]'); if (!t) return; if (t.dataset.x === 'done') exit(); else { const all = ids(); if (sel.size === all.length) sel.clear(); else all.forEach(id => sel.add(id)); delArm = 0; haptic('selection'); paint(); } });
      hd.append(c);
    }
    v.classList.toggle('plsel', on);
    rows().forEach(r => {
      const id = r.dataset.dm;
      if (!r.querySelector('.sck')) r.insertAdjacentHTML('afterbegin', `<span class="sck" aria-hidden="true">${IC.ck}</span>`);
      r.classList.toggle('pk', on && sel.has(id)); /* 'on' is taken: it marks an online rider (pl/chat.js dots) */
      r.setAttribute('aria-pressed', on ? String(sel.has(id)) : 'false');
      const nm = r.querySelector('.dn b');
      if (nm && !r.querySelector('.mutx') && muted(id)) nm.insertAdjacentHTML('afterend', small(IC.mute, 'mutx'));
      if (nm && !r.querySelector('.pinx') && pinned(id)) nm.insertAdjacentHTML('afterend', small(IC.pin, 'pinx'));
      const dl = r.querySelector('.dl');
      if (dl && unr(id) && !realUnread(id)) { const b = dl.querySelector('i'); if (b) { b.className = 'udot'; b.textContent = ''; b.setAttribute('aria-label', 'Unread'); } else dl.insertAdjacentHTML('beforeend', '<i class="udot" aria-label="Unread"></i>'); r.classList.add('un'); }
    });
    if (on) {
      /* a chat that vanished (deleted elsewhere) drops out of the selection */
      const have = new Set(ids()); [...sel].forEach(id => have.has(id) || sel.delete(id));
      drawBar();
    }
  }

  /* hold to select; in select mode a tap toggles instead of opening the chat */
  let st = null;
  document.addEventListener('pointerdown', e => {
    const r = e.target.closest && e.target.closest('#v-chats [data-dm]'); if (!r || (e.button && e.button !== 0)) { eat = false; return; }
    eat = false; const id = r.dataset.dm; if (on) return;
    st = { x: e.clientX, y: e.clientY, r, id, t: setTimeout(() => { r.classList.remove('held'); eat = true; st = null; enter(id); }, HOLD_MS) };
    r.classList.add('held');
  }, true);
  const cancel = () => { if (!st) return; clearTimeout(st.t); st.r.classList.remove('held'); st = null; };
  document.addEventListener('pointermove', e => { if (st && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 9) cancel(); }, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('scroll', cancel, true);
  document.addEventListener('contextmenu', e => {
    const r = e.target.closest && e.target.closest('#v-chats [data-dm]'); if (!r) return;
    e.preventDefault(); if (st) return; if (!on) { eat = true; enter(r.dataset.dm); } /* right-click on a computer */
  }, true);
  document.addEventListener('click', e => {
    if (!e.isTrusted) return; /* plHaptic clicks a hidden switch; that must not count as the tap */
    const r = e.target.closest && e.target.closest('#v-chats [data-dm]'); if (!r) return;
    if (eat) { eat = false; e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (on) { e.stopImmediatePropagation(); e.preventDefault(); toggle(r.dataset.dm); }
  }, true);
  /* leaving the Chats tab or pressing back ends select mode */
  document.addEventListener('click', e => { if (on && e.target.closest && e.target.closest('#dock [data-v]')) exit(); }, true);
  document.addEventListener('keydown', e => { if (on && e.key === 'Escape') exit(); });
  setInterval(() => { const v = document.getElementById('v-chats'); if (on && v && !v.offsetParent) exit(); }, 800);

  const st0 = document.createElement('style'); st0.textContent = css; document.head.append(st0);

  window.PLSEL = {
    paint,
    pin: id => pinned(id) ? 1 : 0,
    unr,
    seen: id => { if (unr(id)) { setIn('dmUnr', id, false); save(); } },
    active: () => on
  };
})();

/* Pitlean: small rider summary card, full-screen chat header menu, friends count + list on profiles (Ali, Dec 15) */
(function () {
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const rid = id => (X().RIDERS || []).find(r => r.id === id);
  const e = s => (X().esc ? X().esc(s) : String(s == null ? '' : s));
  const img = p => window.avFor(p);
  const fmtN = n => (typeof fmt === 'function' ? fmt(n) : String(n));
  const live = id => !!((window.LIVE_ROUTES || {})[id] || (window.PLL && PLL.has && PLL.has(id)));
  const cache = {}; /* friends lists by rider id: {t, list} */

  const css = `
  .plsc-s{position:fixed;inset:0;z-index:77;background:rgba(0,0,0,.45);opacity:0;transition:opacity .22s}
  .plsc-s.on{opacity:1}
  .plsc{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 96px);z-index:77;width:min(calc(100% - 28px),380px);translate:-50% 0;
    background:#141417;border:1px solid var(--line2,#2a2a30);border-radius:22px;padding:14px;transform:translateY(24px) scale(.96);opacity:0;
    transition:transform .32s cubic-bezier(.22,1,.36,1),opacity .22s;touch-action:none}
  .plsc.on{transform:none;opacity:1}
  .plsc .pt{display:flex;gap:12px;align-items:center}
  .plsc .pt img{width:54px;height:54px;border-radius:50%;object-fit:cover;flex:none;background:#222}
  .plsc .pt b{display:block;font-size:19px;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .plsc .pt small{display:block;color:var(--mut);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .plsc .pt .sp{min-width:0;flex:1}
  .plsc .lv{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:#5bd46f;margin-top:2px}
  .plsc .lv i{width:7px;height:7px;border-radius:50%;background:#5bd46f}
  .plsc .st{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}
  .plsc .st div{background:rgba(255,255,255,.04);border-radius:12px;padding:8px 6px;text-align:center}
  .plsc .st b{display:block;font-size:17px}
  .plsc .st span{font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}
  .plsc .bk{font-size:12px;color:var(--mut);margin:-4px 0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .plsc .btn{width:100%;justify-content:center}
  .plfr{display:flex;align-items:center;gap:10px;width:100%;margin:2px 0 14px;padding:12px 14px;border-radius:16px;border:1px solid var(--line2,#2a2a30);background:rgba(255,255,255,.03);color:inherit;text-align:left}
  .plfr .fa{display:flex}
  .plfr .fa img{width:28px;height:28px;border-radius:50%;object-fit:cover;border:2px solid #050506;margin-left:-8px;background:#222}
  .plfr .fa img:first-child{margin-left:0}
  .plfr b{font-size:20px}
  .plfr span{color:var(--mut);font-size:14px;flex:1}
  .plfr svg{color:var(--mut)}
  .plfl{position:fixed;inset:0;z-index:77;background:#050506;overflow-y:auto;padding:calc(env(safe-area-inset-top) + 8px) 16px calc(env(safe-area-inset-bottom) + 28px);
    transform:translateX(100%);transition:transform .3s cubic-bezier(.22,1,.36,1)}
  .plfl.on{transform:none}
  .plfl .tp{display:flex;align-items:center;gap:12px;margin-bottom:12px}
  .plfl .tp span{font-weight:700;font-size:18px}
  .plfl .rw{display:flex;align-items:center;gap:12px;width:100%;padding:10px 4px;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.06);color:inherit;text-align:left}
  .plfl .rw img{width:46px;height:46px;border-radius:50%;object-fit:cover;background:#222}
  .plfl .rw b{display:block;font-size:16px}
  .plfl .rw small{color:var(--mut);font-size:13px}
  .rpg{z-index:76!important}
  #modal.modal{z-index:90!important}
  /* full-screen chat */
  .sheet.chatfull{top:var(--vvt,0px);bottom:auto;height:var(--vvh,100dvh);max-height:none;width:100%;border-radius:0!important;border:0!important}
  .sheet.chatfull .grab{display:none}
  .sheet.chatfull.kbup .cin{padding-bottom:8px!important}
  .sheet.chatfull #sbd{flex:1;min-height:0;display:flex;flex-direction:column;padding-bottom:0}
  .sheet.chatfull #dmC{flex:1;justify-content:flex-end}
  .sheet.chatfull .dmsh{position:sticky;top:0;z-index:3;background:#111114;margin:0 -18px;padding:calc(env(safe-area-inset-top) + 8px) 12px 10px;border-bottom:1px solid rgba(255,255,255,.06);display:flex;align-items:center;gap:8px}
  .sheet.chatfull .dmsh #sx{order:-1}
  .sheet.chatfull .cin{background:#111114!important;margin:0 -18px;padding-left:12px;padding-right:12px}
  .dmhd .sp{flex:1;min-width:0}
  .dmhd .chev{opacity:.55;margin-left:auto;padding:0 4px;display:inline-flex;transform:rotate(90deg);transition:transform .32s cubic-bezier(.22,1,.36,1)}
  .dmsh.mopen .dmhd .chev{transform:rotate(-90deg)}
  .dmmenu{position:absolute;right:12px;top:calc(100% + 8px);z-index:5;width:min(78%,300px);background:#262629;border:1px solid rgba(255,255,255,.09);border-radius:20px;padding:4px 16px;
    box-shadow:0 22px 50px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.3);transform-origin:calc(100% - 22px) -8px;visibility:hidden;opacity:0;transform:translateY(-10px) scale(.86);
    transition:transform .34s cubic-bezier(.2,1.1,.3,1),opacity .2s ease,visibility 0s linear .34s}
  .dmmenu.on{visibility:visible;opacity:1;transform:none;transition:transform .42s cubic-bezier(.2,1.25,.32,1),opacity .18s ease,visibility 0s}
  .dmmenu > *{opacity:0;transform:translateY(-6px);transition:opacity .2s ease,transform .3s cubic-bezier(.22,1,.36,1)}
  .dmmenu.on > *{opacity:1;transform:none}
  .dmmenu.on > *:nth-child(1){transition-delay:.04s}.dmmenu.on > *:nth-child(2){transition-delay:.08s}.dmmenu.on > *:nth-child(3){transition-delay:.12s}
  .dmmenu.on > *:nth-child(4){transition-delay:.16s}.dmmenu.on > *:nth-child(5){transition-delay:.2s}.dmmenu.on > *:nth-child(6){transition-delay:.24s}
  .dmmenu button{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:15px 0;border:0;border-bottom:1px solid rgba(255,255,255,.08);background:none;color:#f2f2f4;font:inherit;font-size:16px;text-align:left;border-radius:0}
  .dmmenu button svg{flex:none;opacity:.9}
  .dmmenu button:active{opacity:.6}
  .dmmenu button.dg{color:#ff6b74}
  .dmmenu .nt{font-size:13px;color:var(--mut);padding:12px 0 12px;line-height:1.45}`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>';
  const BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>';

  /* ---------- friends ---------- */
  async function friends(id, fresh) {
    const c = sb(), r = rid(id); if (!c || !r || !r.real) return null;
    const k = cache[id]; if (k && !fresh && Date.now() - k.t < 60000) return k.list;
    const { data, error } = await c.rpc('friends_of', { who: id }); if (error) return k ? k.list : null;
    cache[id] = { t: Date.now(), list: data || [] }; return cache[id].list;
  }
  function friendsBtn(list) {
    const n = list.length, f = list.slice(0, 4);
    return `<div class="fa">${f.map(x => `<img src="${e(img(x))}" alt="">`).join('')}</div><b>${n}</b><span>${n === 1 ? 'Friend' : 'Friends'}</span>${CHEV}`;
  }
  function friendsPage(id) {
    const r = rid(id); if (!r) return;
    document.querySelector('.plfl')?.remove();
    const el = document.createElement('section'); el.className = 'plfl'; el.setAttribute('data-scroll', ''); el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="tp"><button class="ibtn glass" type="button" aria-label="Back">${BACK}</button><span>${e(r.name)}'s friends</span></div><div class="ls"><div class="empty">Loading…</div></div>`;
    document.body.append(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 320); };
    el.querySelector('.tp button').onclick = close;
    swipeBack(el, close);
    friends(id, 1).then(list => {
      const ls = el.querySelector('.ls'); if (!ls) return;
      if (!list || !list.length) { ls.innerHTML = `<div class="empty">No friends yet.</div>`; return; }
      const me = window.PL && PL.user && PL.user.id;
      ls.innerHTML = list.map(x => `<button class="rw" type="button" data-f="${e(x.id)}"><img src="${e(img(x))}" alt=""><span><b>${e(x.name || x.username)}</b><small>@${e(x.username)}${x.city ? ' · ' + e(x.city) : ''}${x.id === me ? ' · you' : ''}</small></span></button>`).join('');
      ls.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {
        const f = b.dataset.f; if (f === me) return;
        if (!rid(f)) { toast('This rider is not loaded yet'); return; }
        riderPage(f); setTimeout(() => el.remove(), 300);
      });
    });
  }
  function swipeBack(el, close) {
    let x0 = null, y0 = 0, dx = 0;
    el.addEventListener('touchstart', ev => { const t = ev.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; }, { passive: true });
    el.addEventListener('touchmove', ev => { if (x0 == null) return; const t = ev.touches[0]; dx = t.clientX - x0; if (Math.abs(t.clientY - y0) > Math.abs(dx) && Math.abs(dx) < 12) { x0 = null; el.style.transform = ''; return; } if (dx > 0) { el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`; } }, { passive: true });
    el.addEventListener('touchend', () => { if (x0 == null) return; x0 = null; el.style.transition = ''; el.style.transform = ''; if (dx > 110) close(); });
  }

  /* ---------- small floating summary card ---------- */
  function card(id) {
    const r = rid(id); if (!r) return false;
    closeCard(); window.PLF && PLF.seen && PLF.seen(id);
    const s = document.createElement('div'); s.className = 'plsc-s';
    const c = document.createElement('div'); c.className = 'plsc'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', r.name);
    const bikes = (r.bikes || []).filter(Boolean);
    c.innerHTML = `<div class="pt"><img src="${e(img(r))}" alt=""><div class="sp"><b>${e(r.name)}</b><small>@${e(r.handle || '')}${r.city ? ' · ' + e(r.city) : ''}</small>${live(id) ? '<span class="lv"><i></i>Riding now</span>' : ''}</div></div>
      <div class="st"><div><b>${fmtN(r.km || 0)}</b><span>km</span></div><div><b>${fmtN(r.rides || 0)}</b><span>rides</span></div><div><b class="fn">${r.real && sb() ? '…' : '–'}</b><span>friends</span></div></div>
      ${bikes.length ? `<div class="bk">🏍 ${bikes.map(e).join(' · ')}</div>` : ''}
      <button class="btn pri" type="button" id="plscV">View profile</button>`;
    document.body.append(s, c);
    requestAnimationFrame(() => requestAnimationFrame(() => { s.classList.add('on'); c.classList.add('on'); }));
    s.onclick = closeCard;
    c.querySelector('#plscV').onclick = () => { closeCard(); riderPage(id); };
    let y0 = null; c.addEventListener('touchstart', ev => { y0 = ev.touches[0].clientY; }, { passive: true });
    c.addEventListener('touchmove', ev => { if (y0 == null) return; const d = ev.touches[0].clientY - y0; if (d > 0) { c.style.transition = 'none'; c.style.transform = `translateY(${d}px)`; } }, { passive: true });
    c.addEventListener('touchend', ev => { if (y0 == null) return; const d = (ev.changedTouches[0].clientY - y0); y0 = null; c.style.transition = ''; c.style.transform = ''; if (d > 60) closeCard(); });
    friends(id).then(l => { const b = c.querySelector('.fn'); if (b && l) b.textContent = fmtN(l.length); });
    return true;
  }
  function closeCard() {
    document.querySelectorAll('.plsc,.plsc-s').forEach(x => { x.classList.remove('on'); setTimeout(() => x.remove(), 260); });
  }

  /* ---------- extras on the full profile page: friends, show on map, block ---------- */
  function page(el, id, close) {
    const r = rid(id); if (!r) return;
    const h = el.querySelector('.rpgh');
    if (h && r.real && sb()) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'plfr'; b.innerHTML = `<b>…</b><span>Friends</span>${CHEV}`;
      h.after(b); b.onclick = () => { if (el._pg && el._pg.go) el._pg.go('friends'); else friendsPage(id); };
      friends(id).then(l => { if (l) b.innerHTML = friendsBtn(l); });
    }
    const fs = (X().S.me.friends || {})[id];
    if ((fs === 'friend' || fs === 'sent') && window.PLF && PLF.remove) {
      const sp = [...el.querySelectorAll('.row span.btn')].find(x => /Friends|Request sent/.test(x.textContent));
      if (sp) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.style.color = fs === 'friend' ? '#5bd46f' : 'var(--mut)';
        b.innerHTML = fs === 'friend' ? '✓ Friends ▾' : 'Request sent ▾'; sp.replaceWith(b);
        b.onclick = () => ask(fs === 'friend' ? `Remove @${e(r.handle || '')} as a friend? They won't be told, and you can add them again later.` : `Cancel your friend request to @${e(r.handle || '')}?`,
          fs === 'friend' ? 'Remove friend' : 'Cancel request', async () => { await PLF.remove(id); delete cache[id]; riderPage(id); });
      }
    }
    /* Ali 07:46Z Dec 19: the big "Show on map" button was too big. Now a small link next to "Riding now" in the header */
    if (live(id) && !isBlk(id)) {
      let lv = el.querySelector('.pfh .pflv');
      if (!lv) { const u = el.querySelector('.pfh .pfu'); if (u) { lv = document.createElement('span'); lv.className = 'pflv'; lv.innerHTML = '<i></i>Online'; u.after(lv); } }
      if (lv) {
        const m = document.createElement('button'); m.type = 'button'; m.className = 'pfmap'; m.textContent = 'Show on map';
        m.onclick = () => { close(); showOnMap(id); }; lv.append(m);
      }
    }
    const msg = el.querySelector('#rpgM'); if (msg) msg.onclick = () => { close(); setTimeout(() => dmOpen(id), 60); };
    const bl = document.createElement('button'); bl.type = 'button';
    if (isBlk(id)) { bl.className = 'btn wide'; bl.textContent = 'Unblock @' + (r.handle || ''); bl.onclick = () => { unblock(id); riderPage(id); }; }
    else { bl.className = 'btn danger wide'; bl.textContent = 'Block @' + (r.handle || ''); bl.onclick = () => blockRider(id, () => { close(); render(); }); }
    bl.style.marginTop = '20px'; el.append(bl);
  }

  /* ---------- chat: full screen, tap the name for chat settings ---------- */
  /* Ali 08:12Z Dec 16: the message box jumped around with the iPhone keyboard (gap above it, hidden behind it, stuck to the
     top). iOS fires visualViewport events late or not at all while the keyboard slides, so while the chat is open we follow
     the visible area every frame, drop the home-bar padding while the keyboard is up, keep the newest messages in view, and
     put the page back where it was when the keyboard closes. */
  let chatRaf = 0, lastFit = '', baseH = 0, baseO = -1, focusY = null;
  const chatOpen = sh => sh && sh.classList.contains('chatfull') && sh.classList.contains('on');
  const typing = sh => { const a = document.activeElement; return !!(a && sh.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)); };
  function fitChat() {
    const sh = document.getElementById('sheet'), vv = window.visualViewport; if (!sh) return;
    if (!sh.classList.contains('chatfull') || !vv) { sh.style.removeProperty('--vvh'); sh.style.removeProperty('--vvt'); sh.classList.remove('kbup'); lastFit = ''; return; }
    const o = screen.orientation ? screen.orientation.type : (innerWidth > innerHeight ? 'l' : 'p');
    if (o !== baseO) { baseO = o; baseH = 0; }
    const tp = typing(sh);
    if (!tp) baseH = Math.max(baseH, vv.height);
    const h = Math.round(vv.height), t = Math.max(0, Math.round(vv.offsetTop));
    const kb = tp && (vv.height < (baseH || innerHeight) - 120 || innerHeight - vv.height > 120);
    const key = h + '|' + t + '|' + kb; if (key === lastFit) return;
    const sb = document.getElementById('sbd'), atEnd = sb && sb.scrollHeight - sb.scrollTop - sb.clientHeight < 80;
    lastFit = key;
    sh.style.setProperty('--vvh', h + 'px'); sh.style.setProperty('--vvt', t + 'px'); sh.classList.toggle('kbup', kb);
    if (sb && atEnd) sb.scrollTop = sb.scrollHeight;
  }
  function chatLoop() {
    cancelAnimationFrame(chatRaf);
    const tick = () => { const sh = document.getElementById('sheet'); fitChat(); if (chatOpen(sh)) chatRaf = requestAnimationFrame(tick); else chatRaf = 0; };
    chatRaf = requestAnimationFrame(tick);
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', fitChat); visualViewport.addEventListener('scroll', fitChat); }
  document.addEventListener('focusin', e => {
    const sh = document.getElementById('sheet'); if (!chatOpen(sh) || !sh.contains(e.target)) return;
    if (focusY === null) focusY = scrollY; fitChat(); if (!chatRaf) chatLoop();
  });
  document.addEventListener('focusout', e => {
    const sh = document.getElementById('sheet'); if (!sh || !sh.contains(e.target)) return;
    setTimeout(() => {
      if (typing(sh)) return;
      if (focusY !== null && Math.abs(scrollY - focusY) > 1) scrollTo(0, focusY); focusY = null; fitChat();
    }, 60);
  });
  let offT = 0;
  function sheetOpen(html) {
    const sh = document.getElementById('sheet'); if (!sh) return; clearTimeout(offT);
    sh.classList.toggle('chatfull', /class="sh dmsh/.test(html)); lastFit = ''; fitChat(); if (sh.classList.contains('chatfull')) chatLoop();
  }
  function sheetClosed() {
    const sh = document.getElementById('sheet'); if (!sh) return; clearTimeout(offT);
    offT = setTimeout(() => { if (!sh.classList.contains('on')) { sh.classList.remove('chatfull'); fitChat(); } }, 500);
  }

  const muted = id => ((X().S && X().S.me && X().S.me.dmMute) || []).includes(id);
  function chatMenu(id) {
    const hd = document.querySelector('#sbd .dmsh'); if (!hd) return;
    let m = hd.querySelector('.dmmenu'); if (m) { const o = !m.classList.contains('on'); m.classList.toggle('on', o); hd.classList.toggle('mopen', o); return; }
    const r = rid(id); if (!r) return;
    m = document.createElement('div'); m.className = 'dmmenu';
    const ic = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    const IC = {p:'<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/><path d="M4 21a8 8 0 0 1 16 0"/>',m:'<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',n:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>',nx:'<path d="M6 8a6 6 0 0 1 9.3-5M18 8c0 7 3 8 3 8H8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/><path d="M3 3l18 18"/>',d:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',b:'<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'};
    const draw = () => {
      m.innerHTML = `<button type="button" data-a="p">View profile${ic(IC.p)}</button>
      ${live(id) ? `<button type="button" data-a="m">Show on map${ic(IC.m)}</button>` : ''}
      <button type="button" data-a="n">${muted(id) ? 'Unmute notifications' + ic(IC.n) : 'Mute notifications' + ic(IC.nx)}</button>
      <button type="button" data-a="d" class="dg">${m._del ? 'Tap again to delete' : 'Delete chat'}${ic(IC.d)}</button>
      <button type="button" data-a="b" class="dg" style="border-bottom:0">Block rider${ic(IC.b)}</button>
      <div class="nt" style="border-top:1px solid rgba(255,255,255,.08)">Deleting clears only your copy of this chat.</div>`;
      m.querySelectorAll('[data-a]').forEach(b => b.onclick = ev => { ev.stopPropagation(); act(b.dataset.a); });
    };
    const act = a => {
      if (a === 'p') { m.classList.remove('on'); hd.classList.remove('mopen'); riderPage(id); }
      else if (a === 'm') { m.classList.remove('on'); hd.classList.remove('mopen'); showOnMap(id); }
      else if (a === 'n') { const S = X().S; const l = new Set(S.me.dmMute || []); l.has(id) ? l.delete(id) : l.add(id); S.me.dmMute = [...l]; save(); toast(l.has(id) ? 'Notifications muted for this chat' : 'Notifications on'); draw(); }
      else if (a === 'd') { if (!m._del) { m._del = 1; draw(); clearTimeout(m._t); m._t = setTimeout(() => { m._del = 0; draw(); }, 4000); return; }
        closeSheet(); if (window.PLC && PLC.clear) PLC.clear(id); else { delete X().S.dm[id]; save(); render(); } toast('Chat deleted'); }
      else if (a === 'b') { m.classList.remove('on'); hd.classList.remove('mopen'); blockRider(id, () => { closeSheet(); render(); }); }
    };
    draw(); hd.append(m); void m.offsetWidth; requestAnimationFrame(() => { m.classList.add('on'); hd.classList.add('mopen'); });
    const off = ev => { if (!m.isConnected) { document.removeEventListener('click', off, true); return; } if (!m.contains(ev.target) && !ev.target.closest('.dmhd')) { m.classList.remove('on'); hd.classList.remove('mopen'); } };
    document.addEventListener('click', off, true);
  }

  window.PLP = { sheetOpen, sheetClosed, card, closeCard, page, chatMenu, friendsPage, friends, muted, BACK, CHEV };
})();

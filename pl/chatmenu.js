/* Pitlean chats: press and hold a message (friends only) for a menu: Focus, Star, Copy, Delete (Ali Dec 17).
   Focus is shared: the message grows a little and pulses red for both riders while they have the chat open.
   If the other rider isn't looking at the chat, they just get a notification (in-app banner, iPhone push).
   Star and "Delete for me" are private (public.dm_marks). "Delete for everyone" (your own messages) wipes the text on the server.
   Server: dm_messages.focus_at/focus_by/gone_at, rpc dm_focus(msg, turn_on), rpc dm_unsend(msg). SQL copy: pl/supabase-chatmenu.sql. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const HOLD_MS = 420;
  let marks = {}, menuOpen = false, justOpened = 0;

  const css = `
  #dmC .cbub{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:transform .25s cubic-bezier(.22,1,.36,1)}
  #dmC .cbub img,#dmC .cbub video{-webkit-touch-callout:none}
  #dmC .cmsg.held .cbub{transform:scale(.96)}
  #dmC .cmsg.lift .cbub{opacity:0}
  #dmC .cmsg.gone .cbub span{font-style:italic;opacity:.6}
  #dmC .cmsg.star .cbub{position:relative}
  #dmC .cmsg.star .cbub::after{content:'★';position:absolute;top:-7px;font-size:13px;line-height:20px;width:20px;height:20px;text-align:center;border-radius:50%;background:#0c0c0e;color:#ffc83d;box-shadow:0 0 0 1.5px #2c2c31}
  #dmC .cmsg.star:not(.me) .cbub::after{right:-7px}
  #dmC .cmsg.me.star .cbub::after{left:-7px}
  #dmC .cmsg.fx{z-index:1;position:relative;margin-top:14px!important;margin-bottom:26px!important}
  #dmC .cmsg.fx .cbub{transform:scale(1.1);animation:plFx 1.4s ease-in-out infinite}
  #dmC .cmsg.fx:not(.me) .cbub{transform-origin:left center}
  #dmC .cmsg.me.fx .cbub{transform-origin:right center}
  @keyframes plFx{0%,100%{box-shadow:0 0 0 2px rgba(255,45,75,.75),0 0 6px 0 rgba(255,40,70,.25);filter:brightness(1)}50%{box-shadow:0 0 0 2.5px #ff3355,0 0 38px 12px rgba(255,40,70,.75);filter:brightness(1.18)}}
  #dmC .cmsg.fx .fxl{position:absolute;top:calc(100% + 8px);white-space:nowrap;font:600 11.5px/1 var(--sans,system-ui);font-style:normal;color:#ff4d63;letter-spacing:.01em}
  #dmC .cmsg.fx:not(.me) .fxl{left:44px}
  #dmC .cmsg.me.fx .fxl{right:6px}
  .plcx{position:fixed;inset:0;z-index:9000;-webkit-user-select:none;user-select:none}
  .plcx .bg{position:absolute;inset:0;background:rgba(0,0,0,.5);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);opacity:0;transition:opacity .22s}
  .plcx.on .bg{opacity:1}
  .plcx .bub{position:fixed;margin:0;transition:transform .3s cubic-bezier(.22,1,.36,1);pointer-events:none}
  .plcx.on .bub{transform:scale(1.04)}
  .plcx .mn{position:fixed;width:236px;background:rgba(38,38,43,.96);border-radius:18px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.55);transform:scale(.6);opacity:0;transition:transform .28s cubic-bezier(.22,1.3,.36,1),opacity .18s}
  .plcx.on .mn{transform:none;opacity:1}
  .plcx .mn button{display:flex;align-items:center;justify-content:space-between;width:100%;padding:14px 16px;background:none;border:0;color:#fff;font:500 16px/1.2 var(--sans,system-ui);text-align:left}
  .plcx .mn button+button{border-top:.5px solid rgba(255,255,255,.1)}
  .plcx .mn button:active{background:rgba(255,255,255,.08)}
  .plcx .mn button.red{color:#ff4d63}
  .plcx .mn button svg{width:20px;height:20px;flex:none;margin-left:12px}
  .plcx .mn small{display:block;padding:12px 16px 4px;color:rgba(255,255,255,.5);font:500 12.5px/1.3 var(--sans,system-ui)}`;

  const ic = {
    focus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5" opacity=".55"/><path d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg>',
    unstar: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>'
  };

  const isFriend = id => ((X().S && X().S.me && X().S.me.friends) || {})[id] === 'friend';
  const curChat = () => { const h = document.querySelector('.dmsh[data-dm]'); return h && document.getElementById('dmC') ? h.dataset.dm : null; };
  const conv = id => (X().S.dm || {})[id];
  const findMsg = (id, el) => { const d = conv(id); if (!d) return null; const i = el.dataset.i, c = el.dataset.c; return d.m.find(m => (i && String(m.id) === i) || (c && m.c === c)) || null; };
  const redraw = id => { if (window.PLC && PLC.redraw) PLC.redraw(id); else { const C = document.getElementById('dmC'); if (C && typeof dmHTML === 'function') C.innerHTML = dmHTML(id); } };
  const haptic = () => { try { window.plHaptic && plHaptic('light'); } catch (_) {} };

  /* ---------- classes dmHTML puts on each message ---------- */
  function cls(m) {
    let s = '';
    if (m.g) s += ' gone';
    if (m.id && marks[m.id] && marks[m.id].s) s += ' star';
    if (m.fo && !m.g) s += ' fx';
    return s;
  }
  function after(m) { /* little "Focused by" line under a focused message */
    if (!m.fo || m.g) return '';
    const by = m.fb && m.fb === uid() ? 'You' : (() => { const r = (X().RIDERS || []).find(x => x.id === m.fb); return r ? r.name : 'Your friend'; })();
    return `<i class="fxl">${X().esc ? X().esc(by) : by} focused this</i>`;
  }

  /* ---------- server ---------- */
  async function loadMarks() {
    const c = sb(); if (!c || !uid()) return;
    const { data, error } = await c.from('dm_marks').select('mid,star,hide'); if (error) return;
    marks = {}; (data || []).forEach(r => marks[r.mid] = { s: r.star, h: r.hide });
  }
  const hidden = id => !!(marks[id] && marks[id].h);
  async function setMark(mid, k, v) {
    marks[mid] = Object.assign({ s: false, h: false }, marks[mid], { [k]: v });
    const c = sb(); if (!c) return true;
    const { error } = await c.from('dm_marks').upsert({ uid: uid(), mid, star: marks[mid].s, hide: marks[mid].h }, { onConflict: 'uid,mid' });
    return !error;
  }
  /* row from a realtime UPDATE (either side): focus changes, unsends */
  function upd(row) {
    const me = uid(); if (!me || !row) return;
    const other = row.sender === me ? row.recipient : row.sender, d = conv(other); if (!d) return;
    const m = d.m.find(x => x.id === row.id); if (!m) return;
    const was = m.fo || 0, fo = row.focus_at ? Date.parse(row.focus_at) : 0;
    const changed = was !== fo || (row.gone_at && !m.g);
    if (!changed) return;
    m.fo = fo; m.fb = row.focus_by || null;
    if (row.gone_at) { m.g = 1; m.x = row.body; delete m.a; m.fo = 0; }
    if (typeof save === 'function') save();
    const here = curChat() === other;
    redraw(other);
    if (fo && !was && row.focus_by && row.focus_by !== me) {
      if (here) scrollTo(other, m);
      else if (!(window.PLP && PLP.muted && PLP.muted(other))) {
        const r = (X().RIDERS || []).find(x => x.id === other), name = r ? r.name : 'A friend';
        try { banner({ kind: 'Chats', title: name + ' focused a message', body: m.x.length > 80 ? m.x.slice(0, 80) + '…' : m.x, img: window.avFor && avFor(r), tap: () => { dmOpen(other); setTimeout(() => scrollTo(other, m), 450); } }); }
        catch (_) { toast(name + ' focused a message'); }
      }
    }
  }
  function scrollTo(id, m) {
    requestAnimationFrame(() => {
      const C = document.getElementById('dmC'); if (!C) return;
      const el = C.querySelector(`.cmsg[data-i="${m.id}"]`); const s = document.getElementById('sbd');
      if (el && s) { const r = el.getBoundingClientRect(), sr = s.getBoundingClientRect(); s.scrollBy({ top: r.top - sr.top - sr.height / 2 + r.height / 2, behavior: 'smooth' }); }
    });
  }

  /* ---------- actions ---------- */
  async function focus(id, m) {
    const on = !m.fo, prev = [m.fo, m.fb];
    m.fo = on ? Date.now() : 0; m.fb = on ? uid() : null; redraw(id);
    const c = sb(); if (!c || !m.id) return;
    const { data, error } = await c.rpc('dm_focus', { msg: m.id, turn_on: on });
    if (error) { [m.fo, m.fb] = prev; redraw(id); toast(/friends/i.test(error.message) ? 'Only friends can focus messages' : "Couldn't focus that message. Try again"); return; }
    if (on && data) m.fo = Date.parse(data);
    if (typeof save === 'function') save();
  }
  async function star(id, m) {
    const on = !(marks[m.id] && marks[m.id].s);
    const ok = await setMark(m.id, 's', on); redraw(id);
    if (!ok) { marks[m.id].s = !on; redraw(id); toast("Couldn't save that. Try again"); return; }
    toast(on ? 'Starred' : 'Unstarred');
  }
  async function delMe(id, m) {
    const d = conv(id); if (!d) return;
    if (!m.id) { d.m = d.m.filter(x => x !== m); save(); redraw(id); return; } /* never sent */
    const ok = await setMark(m.id, 'h', true);
    if (!ok) { marks[m.id].h = false; toast("Couldn't delete that. Try again"); return; }
    d.m = d.m.filter(x => x !== m); save(); redraw(id);
  }
  async function delAll(id, m) {
    const c = sb(); if (!c || !m.id) return;
    const { error } = await c.rpc('dm_unsend', { msg: m.id });
    if (error) { toast("Couldn't delete that. Try again"); return; }
    m.g = 1; m.x = 'Message deleted'; delete m.a; m.fo = 0; save(); redraw(id);
  }

  /* ---------- the menu ---------- */
  const PROPS = ['display','flex-direction','align-items','align-self','justify-content','gap','box-sizing','width','height','max-width','padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-bottom','border-top-left-radius','border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius','background-color','background-image','color','font-family','font-size','font-weight','font-style','line-height','letter-spacing','text-align','white-space','overflow','object-fit','opacity','aspect-ratio'];
  function paint(src) { /* copy of the bubble that looks the same outside the chat (styles inlined) */
    const out = src.cloneNode(true), a = [src, ...src.querySelectorAll('*')], b = [out, ...out.querySelectorAll('*')];
    a.forEach((e, i) => { const cs = getComputedStyle(e); const sz = i === 0 || /^(IMG|VIDEO|CANVAS)$/.test(e.tagName); b[i].style.cssText = PROPS.filter(k => sz || (k !== 'width' && k !== 'height')).map(k => `${k}:${cs.getPropertyValue(k)}`).join(';') + (e.tagName === 'EM' ? ';white-space:nowrap' : ''); b[i].removeAttribute('id'); b[i].removeAttribute('class'); });
    out.style.animation = 'none'; out.style.boxShadow = 'none'; out.style.transform = ''; out.style.opacity = '1';
    return out;
  }
  function close(ov, held) {
    if (!ov) return; ov.classList.remove('on'); held && held.classList.remove('held');
    setTimeout(() => { ov.remove(); menuOpen = false; held && held.classList.remove('lift'); }, 220);
  }
  function open(id, el) {
    const m = findMsg(id, el); if (!m) return;
    if (!isFriend(id)) { toast('Add them as a friend to focus, star or delete messages'); return; }
    if (m.p) return; /* still sending */
    menuOpen = true; justOpened = Date.now(); haptic();
    const bub = el.querySelector('.cbub'), r = bub.getBoundingClientRect(), mine = el.classList.contains('me');
    const ov = document.createElement('div'); ov.className = 'plcx'; ov.setAttribute('data-scroll', '');
    const cl = paint(bub); cl.className = 'bub';
    const ow = bub.offsetWidth, oh = bub.offsetHeight;
    cl.style.cssText += `;position:fixed;margin:0;left:${r.left + (r.width - ow) / 2}px;top:${r.top + (r.height - oh) / 2}px;width:${ow}px;height:${oh}px;transform-origin:${mine ? 'right' : 'left'} center`;
    const starOn = m.id && marks[m.id] && marks[m.id].s, sentByMe = m.u === 'me';
    const rows = m.g
      ? `<button data-k="delme" class="red" type="button">Delete for me${ic.del}</button>`
      : `<button data-k="focus" class="red" type="button">${m.fo ? 'Unfocus' : 'Focus'}${ic.focus}</button>` +
        (m.id ? `<button data-k="star" type="button">${starOn ? 'Unstar' : 'Star'}${starOn ? ic.unstar : ic.star}</button>` : '') +
        (m.x && !(m.a && m.a.nc) ? `<button data-k="copy" type="button">Copy${ic.copy}</button>` : '') +
        `<button data-k="del" class="red" type="button">Delete${ic.del}</button>`;
    ov.innerHTML = `<div class="bg"></div><div class="mn">${rows}</div>`;
    ov.insertBefore(cl, ov.lastChild);
    document.body.append(ov);
    const mn = ov.querySelector('.mn');
    const place = () => {
      const vh = window.visualViewport ? visualViewport.height : innerHeight, vw = innerWidth, h = mn.offsetHeight, w = 236, gap = 10;
      let top = r.bottom + gap;
      if (top + h > vh - 20) top = r.top - gap - h;            /* no room under: put it above */
      if (top < 50) top = Math.max(50, Math.min(vh - h - 20, r.top + 40)); /* tall bubble: overlap it */
      const left = mine ? Math.max(12, Math.min(vw - w - 12, r.right - w)) : Math.max(12, Math.min(vw - w - 12, r.left));
      mn.style.top = top + 'px'; mn.style.left = left + 'px'; mn.style.transformOrigin = (top > r.top ? 'top ' : 'bottom ') + (mine ? 'right' : 'left');
    };
    place();
    requestAnimationFrame(() => ov.classList.add('on'));
    el.classList.add('held', 'lift');
    ov.querySelector('.bg').onclick = () => close(ov, el);
    const wire = () => mn.querySelectorAll('button[data-k]').forEach(b => b.onclick = e => {
      e.stopPropagation(); const k = b.dataset.k;
      if (k === 'del') {
        mn.innerHTML = `<small>Delete this message?</small><button data-k="delme" class="red" type="button">Delete for me${ic.del}</button>` +
          (sentByMe && m.id && !m.g ? `<button data-k="delall" class="red" type="button">Delete for everyone${ic.del}</button>` : '') +
          `<button data-k="back" type="button">Cancel${ic.back}</button>`;
        place(); wire(); return;
      }
      if (k === 'back') { close(ov, el); return; }
      close(ov, el);
      if (k === 'focus') focus(id, m);
      else if (k === 'star') star(id, m);
      else if (k === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(m.x) : Promise.reject()).then(() => toast('Copied'), () => toast("Couldn't copy")); }
      else if (k === 'delme') delMe(id, m);
      else if (k === 'delall') delAll(id, m);
    });
    wire();
  }

  /* ---------- press and hold ---------- */
  let hold = null;
  const cancel = () => { if (hold) { clearTimeout(hold.t); hold.el.classList.remove('held'); hold = null; } };
  document.addEventListener('pointerdown', e => {
    if (menuOpen || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.target.closest && e.target.closest('#dmC .cmsg[data-i],#dmC .cmsg[data-c]'); if (!el || el.classList.contains('dmtyp') || e.target.closest('.cav')) return;
    const id = curChat(); if (!id) return;
    cancel();
    hold = { el, x: e.clientX, y: e.clientY, t: setTimeout(() => { const h = hold; hold = null; if (h) open(id, h.el); }, HOLD_MS) };
    setTimeout(() => { if (hold && hold.el === el) el.classList.add('held'); }, 140);
  }, true);
  document.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) cancel(); }, true);
  ['pointerup', 'pointercancel', 'scroll'].forEach(k => document.addEventListener(k, cancel, true));
  document.addEventListener('contextmenu', e => { /* right click on a computer, and stops the iOS/Android long-press menu */
    const el = e.target.closest && e.target.closest('#dmC .cmsg[data-i],#dmC .cmsg[data-c]'); if (!el) return;
    e.preventDefault(); if (!menuOpen && e.pointerType !== 'touch' && !hold) { const id = curChat(); id && open(id, el); }
  }, true);
  document.addEventListener('click', e => { /* the tap that ends a hold must not open a photo or retry a message */
    if (Date.now() - justOpened < 700 && e.target.closest && e.target.closest('#dmC')) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  function start() {
    if (start.done) return; start.done = 1;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.PLCX = { cls, after, hidden, upd, loadMarks, open, _marks: () => marks };
})();

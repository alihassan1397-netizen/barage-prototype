/* Pitlean chat requests (Ali, Dec 17).
   Your first message to a rider is a chat request. Until they accept, you can't send more.
   Riders who are friends, or who have both already written to each other, chat freely.
   Incoming requests sit under "Chat requests" at the top of Chats (red counter, hidden at 0),
   not in the normal list. Open one to read it, then Accept or Decline.
   Server side: public.dm_requests + trigger dm_request_guard on dm_messages (pl/supabase-chatreq.sql). */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  let acc = {}, dec = {}, ch = null, started = false;
  /* acc[id] = 1: accepted either way. dec[id] = 1: you declined their request (it stays hidden for you). */

  const css = `
  .dmrq{display:flex;align-items:center;gap:14px;width:100%;margin:22px 0 0;padding:14px 16px;border:0;border-radius:20px;background:#17171a;color:#f4f4f6;font:650 17px/1.2 var(--sans);letter-spacing:-.01em;text-align:left;cursor:pointer;transition:transform .2s cubic-bezier(.22,1,.36,1),background .2s}
  .dmrq:active{transform:scale(.98);background:#1f1f23}
  .dmrq .rqi{width:40px;height:40px;border-radius:50%;background:#232327;display:grid;place-items:center;flex:none}
  .dmrq .rqi svg{width:20px;height:20px;fill:none;stroke:#f4f4f6;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
  .dmrq span{flex:1}
  .dmrq small{display:block;margin-top:3px;font:500 14px/1.2 var(--sans);color:#8d8d94}
  .dmrq .rqn{min-width:24px;height:24px;padding:0 7px;border-radius:12px;background:#ff2d3d;color:#fff;font:700 13px/24px var(--sans);font-style:normal;text-align:center}
  .dmrq .rqn[hidden]{display:none}
  .dmrq .rqc{width:9px;height:9px;border-right:2px solid #6c6c73;border-bottom:2px solid #6c6c73;transform:rotate(-45deg);margin-left:2px;flex:none}
  .rqbar{padding:12px 16px calc(env(safe-area-inset-bottom) + 12px);background:var(--bg,#0b0b0d);position:sticky;bottom:0;text-align:center}
  .rqbar p{margin:0 0 12px;font:500 14.5px/1.35 var(--sans);color:#a6a6ad}
  .rqbar p b{color:#f4f4f6}
  .rqbar .rqb{display:flex;gap:10px}
  .rqbar .rqb .btn{flex:1}
  .rqhint{margin:0 16px 6px;text-align:center;font:500 13px/1.3 var(--sans);color:#8d8d94}
  .rqpg .uempty{margin-top:60px}`;

  const S = () => X().S || {};
  const esc = s => (X().esc ? X().esc(s) : String(s));
  const friend = id => ((S().me && S().me.friends) || {})[id] === 'friend';

  /* 'ok' chat freely, 'in' they sent you a request, 'out' you sent one and wait, 'new' nothing yet, 'gone' you declined it */
  function st(id) {
    if (!window.PL || !PL.client) return 'ok'; /* preview / offline demo: no requests */
    const d = S().dm && S().dm[id], m = (d && d.m) || [];
    const mine = m.some(x => x.u === 'me' && !x.f), theirs = m.some(x => x.u !== 'me');
    if (acc[id] || friend(id) || (mine && theirs)) return 'ok';
    if (theirs) return dec[id] ? 'gone' : 'in';
    if (mine) return 'out';
    return 'new';
  }
  const incoming = () => Object.keys(S().dm || {}).filter(id => !isBlk(id) && st(id) === 'in' && X().RIDERS.some(r => r.id === id))
    .sort((a, b) => S().dm[b].m.at(-1).t - S().dm[a].m.at(-1).t);
  /* hidden from the normal Chats list: requests (they live under Chat requests) and ones you declined */
  const hide = id => { const s = st(id); return s === 'in' || s === 'gone'; };

  const ICON = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M9 10.5h6"/></svg>';
  function rowHTML() {
    const n = incoming().length;
    return `<button class="dmrq" id="dmRq" type="button" aria-label="Chat requests${n ? ', ' + n + ' new' : ''}"><span class="rqi">${ICON}</span><span>Chat requests<small>${n ? (n === 1 ? '1 rider wants to chat' : n + ' riders want to chat') : 'No new requests'}</small></span><i class="rqn"${n ? '' : ' hidden'}>${n > 99 ? '99+' : n}</i><i class="rqc"></i></button>`;
  }
  /* keep the row (and counter) in step inside the Chats view */
  function drawRow() {
    const v = document.getElementById('v-chats'); if (!v) return;
    let el = document.getElementById('dmRq'); const cap = v.querySelector('.cap.secl');
    if (!cap) return;
    const h = rowHTML(); if (el && el.isConnected && drawRow.last === h) return; /* unchanged: don't redraw (Chats flicker, Dec 19) */ drawRow.last = h;
    const t = document.createElement('div'); t.innerHTML = h; const nu = t.firstChild;
    if (el) el.replaceWith(nu); else cap.before(nu);
    nu.onclick = list;
  }

  function list() {
    const L = incoming();
    const rows = L.length ? `<div class="dml">${L.map((id, i) => { const r = who(id), last = S().dm[id].m.at(-1); return `<button class="dmr un" type="button" data-rq="${esc(id)}" style="--i:${i}">${avOf(r)}<div class="sp"><div class="dn"><b>${esc(r.name)}</b><small>${dmWhen(last.t)}</small></div><div class="dl"><span>${esc(last.x || 'Sent a photo')}</span></div></div></button>`; }).join('')}</div>`
      : `<div class="uempty"><div class="ico">${ICON}</div><b>No chat requests</b><span>When a rider you don't chat with messages you, it shows up here first.</span></div>`;
    sheet(`<div class="sh rqpg"><h3>Chat requests</h3><button class="ibtn glass" id="sx" type="button" aria-label="Close">${X().ICO ? X().ICO.x : '×'}</button></div>
      <p class="rqhint" style="text-align:left;margin:0 0 14px">They can't send you more until you accept.</p>${rows}`, m => {
      m.querySelector('#sx').onclick = X().closeSheet;
      m.querySelectorAll('[data-rq]').forEach(b => b.onclick = () => dmOpen(b.dataset.rq));
    });
  }

  /* the bottom of an open chat: Accept/Decline for a request, a note while yours waits */
  function mount(id) {
    const T = document.getElementById('dmT'); if (!T) return;
    const sh = document.querySelector('.dmsh[data-dm]'); if (!sh || sh.dataset.dm !== id) return;
    const cin = T.closest('.cin'); if (!cin) return;
    const s = st(id), r = who(id), nm = esc((r.name || 'this rider').split(' ')[0]);
    let bar = document.getElementById('rqBar'), hint = document.getElementById('rqHint');
    const want = s === 'in' ? `<p><b>${esc(r.name)}</b> wants to chat with you. They won't know you've read it until you accept.</p><div class="rqb"><button class="btn danger" id="rqNo" type="button">Decline</button><button class="btn wh" id="rqYes" type="button">Accept</button></div>`
      : s === 'out' ? `<p>Chat request sent. You can send more messages once <b>${nm}</b> accepts.</p>`
      : s === 'gone' ? `<p>You declined this chat request.</p><div class="rqb"><button class="btn wh" id="rqYes" type="button">Accept after all</button></div>` : '';
    if (want) {
      if (!bar) { bar = document.createElement('div'); bar.id = 'rqBar'; bar.className = 'rqbar'; cin.before(bar); }
      if (bar.dataset.k !== s) { bar.dataset.k = s; bar.innerHTML = want;
        const y = bar.querySelector('#rqYes'), n = bar.querySelector('#rqNo'); y && (y.onclick = () => answer(id, 'accepted')); n && (n.onclick = () => answer(id, 'declined')); }
      cin.hidden = true; cin.style.display = 'none';
    } else { bar && bar.remove(); cin.hidden = false; cin.style.display = ''; }
    if (s === 'new' && !hint) { hint = document.createElement('div'); hint.id = 'rqHint'; hint.className = 'rqhint'; hint.textContent = 'Your first message sends a chat request.'; cin.before(hint); }
    if (s !== 'new' && hint) hint.remove();
  }

  async function answer(id, status) {
    const c = sb(), me = uid(); if (!c || !me) return;
    if (status === 'accepted') { acc[id] = 1; delete dec[id]; } else { dec[id] = 1; delete acc[id]; }
    sync();
    const { error } = await c.from('dm_requests').upsert({ sender: id, recipient: me, status, at: new Date().toISOString() });
    if (error) { if (status === 'accepted') delete acc[id]; else delete dec[id]; sync(); X().toast('Could not save that. Check your connection'); return; }
    const r = who(id);
    if (status === 'accepted') { X().toast('You can now chat with ' + r.name); window.PLC && PLC.open(id); }
    else { X().closeSheet(); X().toast('Chat request declined'); }
  }

  /* called whenever chats change (from dmBadge) */
  function sync() {
    if (typeof X().VIEW !== 'undefined' && X().VIEW === 'chats') { if (typeof rChats === 'function') rChats(); }
    const sh = document.querySelector('.dmsh[data-dm]'); if (sh) mount(sh.dataset.dm);
    typeof dmBadge === 'function' && dmBadge();
  }

  async function load() {
    const c = sb(), me = uid(); if (!c || !me) return;
    const { data, error } = await c.from('dm_requests').select('sender,recipient,status'); if (error) return;
    acc = {}; dec = {};
    (data || []).forEach(q => { const other = q.sender === me ? q.recipient : q.sender;
      if (q.status === 'accepted') acc[other] = 1; else if (q.recipient === me) dec[other] = 1; });
    sync();
  }
  function onRow(q, live) {
    const me = uid(); if (!q || !me) return; const other = q.sender === me ? q.recipient : q.sender;
    if (q.status === 'accepted') { const was = acc[other]; acc[other] = 1; delete dec[other];
      if (live && !was && q.sender === me) { const r = who(other); try { banner({ kind: 'Chats', title: r.name, body: 'Accepted your chat request', img: window.avFor && window.avFor(r), tap: () => dmOpen(other) }); } catch (_) { X().toast(r.name + ' accepted your chat request'); } } }
    else if (q.recipient === me) { dec[other] = 1; delete acc[other]; }
    sync();
  }
  function start() {
    if (started || !sb() || !uid()) return; started = true;
    const s = document.createElement('style'); s.textContent = css; document.head.append(s);
    load();
    const me = uid();
    ch = sb().channel('rq:' + me)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_requests', filter: 'sender=eq.' + me }, p => onRow(p.new, true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_requests', filter: 'recipient=eq.' + me }, p => onRow(p.new, false))
      .subscribe(x => { if (x === 'SUBSCRIBED' && start.again) load(); start.again = 1; });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
  }

  // shares window.PLR with pl/reports.js (camera/report taps): add to it, never replace it (Dec 17 bug: camera taps did nothing)
  window.PLR = Object.assign(window.PLR || {}, { load, start, st, hide, incoming, drawRow, mount, sync, list, css });
})();

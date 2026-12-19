/* Pitlean chats: real 1:1 messages between riders, live over Supabase Realtime.
   Messages live in public.dm_messages (row level security: only the two riders can read them).
   S.dm stays the app's local view: { [riderId]: { read: ms, m: [{ id, u: 'me'|riderId, t, x, c?, p?, f?, r? }] } }
   Also: typing dots, "online" (presence, off in Ghost mode), "Seen" receipts, blocks synced to the server,
   and the rider list refreshing so new sign-ups appear without a reload. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const TYPING_MS = 4000;
  let started = false, inbox = null, onlineCh = null, online = new Set(), typingFrom = {}, peerCh = {}, lastTypeSent = 0, cur = null;
  let lastBlocks = null, riderT = 0;

  const css = `
  #dmC.noan .cmsg{animation:none}
  #dmC .cmsg.pend .cbub{opacity:.6}
  #dmC .cmsg.fail .cbub{background:#5a1d22}
  #dmC .cmsg.fail .cbub em::after{content:' · not sent, tap to retry'}
  #dmC .dmseen{align-self:flex-end;font-size:11px;color:var(--mut);margin:-4px 4px 0}
  .dmr .av{position:relative}
  .dmr.on .av::after,.dmhd.on .av::after{content:'';position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;background:#3fbf5f;box-shadow:0 0 0 2.5px #0c0c0e;z-index:1}
  .dmhd .av{position:relative}
  /* dot sits on the avatar's edge, so don't clip it (Ali Dec 17); the photo keeps its round crop */
  .dmr.on .av,.dmhd.on .av{overflow:visible}
  .dmr.on .av>img,.dmhd.on .av>img{border-radius:50%}`;

  function conv(id) { if (!X().S.dm) X().S.dm = {}; return X().S.dm[id] || (X().S.dm[id] = { read: 0, m: [] }); }
  const rider = id => X().RIDERS.find(r => r.id === id);
  const openNow = id => cur === id && document.getElementById('dmC');

  /* ---------- drawing ---------- */
  function redraw(id, smooth) {
    const C = openNow(id);
    if (C) {
      C.innerHTML = dmHTML(id); C.classList.add('noan');
      const last = C.querySelector('.cmsg:last-of-type'); if (last && smooth) last.style.animation = 'cmIn .3s cubic-bezier(.22,1,.36,1) both';
      wireRetry(id, C); drawTyping(id);
      const sb2 = document.getElementById('sbd'); if (sb2) requestAnimationFrame(() => sb2.scrollTo({ top: sb2.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }));
    }
    dmBadge(); if (typeof X().VIEW !== 'undefined' && X().VIEW === 'chats') { rChats(); dots(); }
  }
  function drawTyping(id) {
    const C = openNow(id); if (!C) return;
    let el = document.getElementById('plTyp'); const on = typingFrom[id] && typingFrom[id] > Date.now();
    if (on && !el) { el = document.createElement('div'); el.id = 'plTyp'; el.className = 'cmsg dmtyp'; el.innerHTML = '<span class="cav cavh" aria-hidden="true"></span><div class="cbub"><span><i></i><i></i><i></i></span></div>'; C.append(el);
      const s = document.getElementById('sbd'); s && s.scrollTo({ top: s.scrollHeight, behavior: 'smooth' }); }
    if (!on && el) el.remove();
  }
  function dots() {
    document.querySelectorAll('#v-chats [data-dm]').forEach(b => b.classList.toggle('on', online.has(b.dataset.dm)));
    const h = document.querySelector('.dmsh[data-dm]'); if (h) { const id = h.dataset.dm, hd = h.querySelector('.dmhd'); hd && hd.classList.toggle('on', online.has(id));
      const o = document.getElementById('dmOn'); if (o) o.textContent = online.has(id) ? ' · online' : ''; }
  }
  function wireRetry(id, C) {
    C.querySelectorAll('.cmsg.fail').forEach(el => el.onclick = () => {
      const c = el.dataset.c, m = conv(id).m.find(x => x.c === c); if (m) { m.f = 0; m.p = 1; redraw(id); post(id, m); }
    });
  }

  /* ---------- rows from the server ---------- */
  function addRow(row, live) {
    const me = uid(); if (!me) return null;
    const mine = row.sender === me, other = mine ? row.recipient : row.sender;
    if (!mine && isBlk(other)) return null;
    const t = Date.parse(row.created_at);
    if (clears[other] && t <= clears[other]) return null; /* you deleted this chat */
    const d = conv(other);
    if (window.PLCX && PLCX.hidden(row.id)) return null; /* you deleted this message for you */
    if (d.m.some(m => m.id === row.id)) return null;
    const pend = row.client_id && d.m.find(m => m.c === row.client_id && !m.id);
    if (pend) { pend.id = row.id; pend.t = t; pend.p = 0; pend.f = 0; pend.r = row.read_at ? 1 : 0; stamp(pend, row); d.m.sort((a, b) => a.t - b.t); return { other, mine, ack: 1 }; }
    const nm = { id: row.id, u: mine ? 'me' : other, t, x: row.body, r: row.read_at ? 1 : 0 }; stamp(nm, row); if (row.att && row.att.k) nm.a = row.att; if (row.focus_at) { nm.fo = Date.parse(row.focus_at); nm.fb = row.focus_by; } if (row.gone_at) nm.g = 1; d.m.push(nm);
    d.m.sort((a, b) => a.t - b.t);
    if (!mine) {
      if (!row.delivered_at) needDlv();
      if (row.read_at || openNow(other)) d.read = Math.max(d.read || 0, t);
      else if (live && (d.read || 0) >= t) d.read = t - 1; /* phone clock ahead of the server: still count it as new */
    }
    return { other, mine };
  }

  /* sent / delivered / seen times (ms) from a server row; Ali Dec 17 ticks + message info */
  function stamp(m, row) {
    if (row.delivered_at) m.dl = Date.parse(row.delivered_at); else if (row.read_at) m.dl = Date.parse(row.read_at);
    if (row.read_at) { m.r = 1; m.rt = Date.parse(row.read_at); }
  }
  /* this phone got messages: tell the sender (two ticks) */
  let dlvT = 0;
  function needDlv() {
    if (dlvT) return; dlvT = setTimeout(() => { dlvT = 0; const c = sb(); if (c) c.rpc('dm_mark_delivered').then(() => {}, () => {}); }, 400);
  }
  /* status icon after the time on your own message; a stacked group shows its least advanced status */
  const RANK = { sending: 0, sent: 1, dlv: 2, seen: 3 };
  function tickHTML(m, A, i) {
    if (!window.PLTK || m.u !== 'me' || m.f || m.g) return '';
    let st = PLTK.state(m);
    for (let j = i - 1; j >= 0 && A[j].u === 'me' && Math.abs(A[j + 1].t - A[j].t) < 3e5; j--) { if (A[j].f || A[j].g) continue; const s2 = PLTK.state(A[j]); if (RANK[s2] < RANK[st]) st = s2; }
    return PLTK.svg(st);
  }

  let clears = {};
  async function loadClears() {
    const c = sb(); if (!c) return;
    const { data, error } = await c.from('dm_clears').select('peer,before'); if (error) return;
    clears = {}; (data || []).forEach(x => clears[x.peer] = Date.parse(x.before));
  }
  async function clear(id) {
    clears[id] = Date.now(); if (X().S.dm) delete X().S.dm[id]; save(); redraw(null);
    const c = sb(); if (!c) return;
    const { data, error } = await c.rpc('dm_clear', { other: id });
    if (error) { toast('Could not delete the chat on the server. Try again'); return; }
    if (data) clears[id] = Date.parse(data);
  }
  async function loadAll() {
    const c = sb(), me = uid(); if (!c || !me) return;
    await loadClears();
    if (window.PLCX) await PLCX.loadMarks();
    const { data, error } = await c.from('dm_messages').select('id,sender,recipient,body,client_id,created_at,read_at,delivered_at,att,focus_at,focus_by,gone_at').order('created_at', { ascending: false }).limit(2000);
    if (error) return;
    const keep = {}; /* messages still being sent survive the rebuild */
    for (const k in (X().S.dm || {})) { const p = X().S.dm[k].m.filter(m => !m.id && (m.p || m.f)); if (p.length) keep[k] = p; }
    const old = X().S.dm || {}; X().S.dm = {};
    for (const row of (data || []).reverse()) addRow(row, false);
    for (const k in X().S.dm) {
      const got = X().S.dm[k].m.filter(m => m.u !== 'me'), lastRead = got.filter(m => m.r).reduce((a, m) => Math.max(a, m.t), 0);
      const unread = got.filter(m => !m.r);
      X().S.dm[k].read = unread.length ? Math.min(...unread.map(m => m.t)) - 1 : Math.max(lastRead, (old[k] && old[k].read) || 0);
      if (unread.length && cur === k) markRead(k);
    }
    for (const k in keep) { const d = conv(k); keep[k].forEach(m => d.m.push(m)); d.m.sort((a, b) => a.t - b.t); }
    const missing = Object.keys(X().S.dm).some(k => !rider(k)); if (missing) await refreshRiders();
    save(); if (cur) redraw(cur); else redraw(null);
  }

  /* ---------- sending ---------- */
  async function post(id, m) {
    const c = sb(); if (!c) return;
    const row = { recipient: id, body: m.x, client_id: m.c };
    if (m.a) { /* photo / video: upload the file first (pl/chatmedia.js), then write the row */
      try { await PLCM.upload(id, m); }
      catch (e) {
        if (e && e.gone) { /* the file was from an earlier session: can't resend it */
          const d = conv(id); d.m = d.m.filter(x => x !== m); save(); redraw(id); toast('That photo or video is no longer on this phone. Pick it again'); return; }
        m.p = 0; m.f = 1; save(); redraw(id);
        toast(/exceed|too large|size/i.test((e && e.message) || '') ? 'File too big to send' : 'Upload failed. Check your connection and tap it to retry'); return;
      }
      row.att = PLCM.att(m);
    }
    const { data, error } = await c.from('dm_messages').insert(row).select('id,sender,recipient,body,client_id,created_at,read_at,delivered_at,att,focus_at,focus_by,gone_at').single();
    if (error) {
      m.p = 0; m.f = 1; save(); redraw(id);
      const why = /Chat request pending/.test(error.message) ? 'Chat request sent. You can send more once they accept' : /Slow down/.test(error.message) ? 'Slow down a little, too many messages' : /row-level security/.test(error.message) ? "You can't message this rider" : 'Message not sent. Check your connection and tap it to retry';
      toast(why); return;
    }
    addRow(data, true); save(); redraw(id);
  }
  function send(id, m) {
    if (!uid()) { toast('Sign in to send messages'); return; }
    m.c = m.c || Math.random().toString(36).slice(2, 12) + Date.now().toString(36); m.p = 1;
    redraw(id, true); post(id, m);
  }

  /* ---------- read receipts ---------- */
  let readT = {};
  function markRead(id) {
    const c = sb(); if (!c) return; if (window.PLR && PLR.st(id) === 'in') return; /* a chat request stays unseen until you accept */ clearTimeout(readT[id]);
    readT[id] = setTimeout(() => c.rpc('dm_mark_read', { other: id }).then(() => {}, () => {}), 300);
    const d = X().S.dm && X().S.dm[id], now = Date.now(); if (d) d.m.forEach(m => { if (m.u !== 'me' && !m.r) { m.r = 1; m.rt = now; m.dl = m.dl || now; } });
  }
  function seenHTML(id) {
    const d = X().S.dm && X().S.dm[id]; if (!d || !d.m.length) return '';
    if (window.PLTK) return ''; /* the ticks show it now */
    const last = d.m[d.m.length - 1]; return last.u === 'me' && last.r ? '<div class="dmseen">Seen</div>' : '';
  }

  /* ---------- typing ---------- */
  function peer(id) {
    const c = sb(); if (!c) return null; if (peerCh[id]) return peerCh[id];
    const ch = c.channel('ty:' + id, { config: { broadcast: { self: false } } }); ch.subscribe(); peerCh[id] = ch; return ch;
  }
  function typing(id) {
    if (Date.now() - lastTypeSent < 1500) return; lastTypeSent = Date.now();
    const ch = peer(id); ch && ch.send({ type: 'broadcast', event: 'typing', payload: { from: uid() } }).catch(() => {});
  }

  /* ---------- online (presence); Ghost mode hides you ---------- */
  function presence() {
    const c = sb(), me = uid(); if (!c || !me) return;
    const want = !!(X().S && X().S.me && X().S.me.live);
    if (!onlineCh) {
      onlineCh = c.channel('online', { config: { presence: { key: me } } });
      onlineCh.on('presence', { event: 'sync' }, () => { online = new Set(Object.keys(onlineCh.presenceState()).filter(k => k !== me)); dots(); });
      onlineCh.subscribe(st => { if (st === 'SUBSCRIBED') { presence.on = null; presence(); } });
      return;
    }
    if (presence.on === want) return; presence.on = want;
    if (want) onlineCh.track({ at: Date.now() }).catch(() => {}); else onlineCh.untrack().catch(() => {});
  }

  /* ---------- blocks go to the server so blocked riders can't message you ---------- */
  async function syncBlocks() {
    const c = sb(), me = uid(); if (!c || !me || !X().S || !X().S.me) return;
    const now = [...new Set(X().S.me.blocked || [])].filter(x => /^[0-9a-f-]{36}$/.test(x)).sort(), k = now.join(',');
    if (k === lastBlocks) return;
    const prev = lastBlocks == null ? null : lastBlocks ? lastBlocks.split(',') : [];
    try {
      if (prev == null) { /* first run: make the server match */
        const { data } = await c.from('blocks').select('blocked'); const srv = (data || []).map(r => r.blocked);
        const add = now.filter(x => !srv.includes(x)), del = srv.filter(x => !now.includes(x));
        if (add.length) await c.from('blocks').insert(add.map(b => ({ blocked: b })));
        if (del.length) await c.from('blocks').delete().in('blocked', del);
      } else {
        const add = now.filter(x => !prev.includes(x)), del = prev.filter(x => !now.includes(x));
        if (add.length) await c.from('blocks').upsert(add.map(b => ({ blocker: me, blocked: b })), { ignoreDuplicates: true });
        if (del.length) await c.from('blocks').delete().in('blocked', del);
      }
      lastBlocks = k;
    } catch (_) {}
  }

  /* ---------- riders: new sign-ups appear without a reload ---------- */
  /* Ali 07:48Z Dec 19: a profile said 1 ride but "No rides recorded yet": only the counters were refreshed, never recent
     rides, bike photos or avatar. Every public field is refreshed now. */
  async function refreshRiders() {
    try {
      const L = await PL.riders(); let changed = false;
      for (const r of L) { const o = rider(r.id); if (!o) { X().RIDERS.push(r); changed = true; } else for (const k of Object.keys(r)) if (k !== 'id' && k !== 'color') if (JSON.stringify(o[k]) !== JSON.stringify(r[k])) { o[k] = r[k]; changed = true; } }
      if (changed && typeof render === 'function' && !document.querySelector('#sheet.on,.modal.on')) render();
      riderT = Date.now();
    } catch (_) {}
  }

  /* ---------- realtime ---------- */
  function connect() {
    const c = sb(), me = uid(); if (!c || !me) return;
    if (inbox) { const o = inbox; inbox = null; try { c.removeChannel(o); } catch (_) {} }
    if (connect.ty) { try { c.removeChannel(connect.ty); } catch (_) {} connect.ty = null; }
    const box = c.channel('dm:' + me); inbox = box; box
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: 'recipient=eq.' + me }, p => incoming(p.new))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: 'sender=eq.' + me }, p => { const a = addRow(p.new, true); if (a) { save(); redraw(a.other); } })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dm_messages', filter: 'recipient=eq.' + me }, p => { window.PLCX && PLCX.upd(p.new); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dm_messages', filter: 'sender=eq.' + me }, p => {
        window.PLCX && PLCX.upd(p.new);
        const r = p.new, d = X().S.dm && X().S.dm[r.recipient]; if (!d) return; const m = d.m.find(x => x.id === r.id); if (!m) return;
        const k = m.dl + ':' + m.rt; stamp(m, r); if (k !== m.dl + ':' + m.rt) { save(); redraw(r.recipient); }
      })
      .subscribe(st => {
        if (st === 'SUBSCRIBED') { if (connect.again) loadAll(); connect.again = 1; }
        else if ((st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') && inbox === box) { if (connect.retry) return; connect.retry = setTimeout(() => { connect.retry = 0; connect(); }, 3000); }
      });
    const ty = c.channel('ty:' + me, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const f = payload && payload.from; if (!f || isBlk(f)) return; typingFrom[f] = Date.now() + TYPING_MS; drawTyping(f);
        setTimeout(() => drawTyping(f), TYPING_MS + 50);
      }).subscribe();
    connect.ty = ty;
  }
  async function incoming(row) {
    const a = addRow(row, true); if (!a) return;
    typingFrom[a.other] = 0;
    if (!rider(a.other)) await refreshRiders();
    const here = openNow(a.other);
    if (here) markRead(a.other);
    save(); redraw(a.other, true);
    if (!here && !(window.PLP && PLP.muted(a.other))) {
      const r = rider(a.other), name = r ? r.name : 'A rider';
      try { banner({ kind: 'Chats', title: (window.PLR && PLR.st(a.other) === 'in' ? 'Chat request · ' : '') + name, body: row.body.length > 80 ? row.body.slice(0, 80) + '…' : row.body, img: window.avFor(r), tap: () => dmOpen(a.other) }); }
      catch (_) { toast(name + ' sent you a message'); }
    }
  }

  function start() {
    if (started || !sb() || !uid()) return; started = true;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    connect(); loadAll(); presence(); syncBlocks();
    setInterval(() => { presence(); syncBlocks(); if (Date.now() - riderT > 60000 && document.visibilityState === 'visible') refreshRiders(); }, 3000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { loadAll(); refreshRiders(); } });
    const v = new MutationObserver(() => dots()); const vc = document.getElementById('v-chats'); vc && v.observe(vc, { childList: true });
  }

  window.PLC = {
    start, send, typing, seen: seenHTML, tick: tickHTML, conv: id => X().S.dm && X().S.dm[id],
    on: id => online.has(id),
    open(id) { cur = id; const d = X().S.dm && X().S.dm[id]; if (d && d.m.some(m => m.u !== 'me' && !m.r)) markRead(id); setTimeout(() => { const C = document.getElementById('dmC'); if (C) { C.classList.add('noan'); wireRetry(id, C); } dots(); }, 400); },
    close(id) { if (cur === id) cur = null; },
    refreshRiders, clear, redraw,
    /* pull to refresh on the Chats tab (Ali Dec 17): reload every chat, riders and online dots */
    reload: () => Promise.allSettled([loadAll(), refreshRiders(), presence()])
  };
})();

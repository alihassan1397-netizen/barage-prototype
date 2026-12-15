/* Pitlean friend requests between real accounts (public.friend_requests, live over Realtime).
   S.me.friends[id] = 'friend' | 'sent' | 'in' (they asked you). Incoming requests land in the bell
   with Accept / Reject; when someone accepts yours you get "accepted" in the bell. */
(function () {
  'use strict';
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  let started = false, ch = null;

  function apply(rows, live) {
    const me = uid(); if (!me || typeof S === 'undefined' || !S) return;
    const prev = S.me.friends || {}, next = {};
    for (const r of rows) {
      const other = r.from_id === me ? r.to_id : r.from_id;
      if (r.status === 'accepted') next[other] = 'friend';
      else if (r.status === 'pending') next[other] = r.from_id === me ? 'sent' : 'in';
    }
    S.notifs = S.notifs || [];
    let bell = false;
    for (const id in next) {
      if (next[id] === 'in' && !S.notifs.some(n => n.k === 'freq' && n.rid === id)) {
        S.notifs.unshift({ id: 'fr-' + id.slice(0, 8) + Date.now().toString(36), k: 'freq', rid: id, t: Date.now(), read: false }); bell = true;
        if (live) ping(id, 'sent you a friend request', 'Tap to accept or reject');
      }
      if (next[id] === 'friend' && prev[id] === 'sent') {
        S.notifs.unshift({ id: 'fa-' + id.slice(0, 8) + Date.now().toString(36), k: 'acc', rid: id, t: Date.now(), read: false }); bell = true;
        if (live) ping(id, 'accepted your friend request', "You're now friends");
      }
    }
    /* requests that were withdrawn or answered elsewhere leave the bell */
    S.notifs = S.notifs.filter(n => n.k !== 'freq' || next[n.rid] === 'in' || n.done);
    S.me.friends = next;
    save(); if (typeof bellUpd === 'function') bellUpd();
    if (document.getElementById('ntfL') && typeof ntfDraw === 'function') ntfDraw();
    if (bell || live) refreshOpen();
  }
  function ping(id, what, body) {
    const r = RIDERS.find(x => x.id === id);
    try { banner({ kind: 'Friends', title: '@' + (r ? r.handle : 'A rider') + ' ' + what, body, img: (r && safeImg(r.avatar)) || DEFAV, tap: () => openNotifs() }); } catch (_) {}
  }
  function refreshOpen() {
    const h = document.querySelector('#sbd #afr, #sbd .sh .lg'); /* a rider profile is open: redraw it */
    const sh = document.getElementById('sheet');
    if (h && sh && sh.classList.contains('on') && refreshOpen.id && !document.getElementById('ntfL')) { try { riderSheet(refreshOpen.id); } catch (_) {} }
  }
  async function load(live) {
    const c = sb(); if (!c || !uid()) return;
    const { data, error } = await c.from('friend_requests').select('from_id,to_id,status'); if (error) return;
    const missing = (data || []).some(r => !RIDERS.some(x => x.id === r.from_id || x.id === r.to_id) && (r.from_id !== uid() || r.to_id !== uid()));
    if (missing && window.PLC) await PLC.refreshRiders();
    apply(data || [], live);
  }
  async function add(id) {
    const c = sb(), me = uid(); if (!c || !me) return;
    const st = (S.me.friends || {})[id]; const r = RIDERS.find(x => x.id === id);
    if (st === 'friend' || st === 'sent') return;
    if (st === 'in') return accept(id);
    S.me.friends = S.me.friends || {}; S.me.friends[id] = 'sent'; save();
    const { error } = await c.from('friend_requests').insert({ to_id: id });
    if (error) {
      if (/duplicate/i.test(error.message)) { load(); return; }
      delete S.me.friends[id]; save(); toast(/row-level/.test(error.message) ? "You can't add this rider" : 'Request not sent. Check your connection'); return;
    }
    toast('Friend request sent to @' + (r ? r.handle : 'rider'));
  }
  async function answer(id, ok) {
    const c = sb(), me = uid(); if (!c || !me) return;
    const { error } = await c.from('friend_requests').update({ status: ok ? 'accepted' : 'rejected' }).eq('from_id', id).eq('to_id', me).eq('status', 'pending');
    if (error) { toast('Could not answer. Check your connection'); return; }
    const r = RIDERS.find(x => x.id === id);
    S.notifs = (S.notifs || []).filter(n => !(n.k === 'freq' && n.rid === id));
    if (ok) S.notifs.unshift({ id: 'fy-' + Date.now().toString(36), k: 'acc2', rid: id, t: Date.now(), read: true });
    toast(ok ? "You're now friends with @" + (r ? r.handle : 'rider') : 'Request removed');
    load();
  }
  const accept = id => answer(id, true), reject = id => answer(id, false);
  function connect() {
    const c = sb(), me = uid(); if (!c || !me || ch) return;
    ch = c.channel('fr:' + me)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: 'to_id=eq.' + me }, () => load(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: 'from_id=eq.' + me }, () => load(true))
      .subscribe(st => { if (st === 'SUBSCRIBED') load(false); });
  }
  /* bell rows for requests */
  function row(n, r) {
    if (n.k === 'freq') return { txt: `<b>@${esc(r.handle)}</b> sent you a friend request.`, btns: `<div class="nb"><button class="btn sm pri" data-fa="${r.id}" type="button">Accept</button><button class="btn sm" data-fr="${r.id}" type="button">Reject</button><button class="btn sm" data-vp="${r.id}" type="button">View profile</button></div>` };
    if (n.k === 'acc2') return { txt: `You and <b>@${esc(r.handle)}</b> are now friends.`, btns: `<div class="nb"><button class="btn sm" data-vp="${r.id}" type="button">View profile</button></div>` };
    return null;
  }
  function wire(L) {
    L.querySelectorAll('[data-fa]').forEach(b => b.onclick = () => { b.disabled = true; accept(b.dataset.fa); });
    L.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { b.disabled = true; reject(b.dataset.fr); });
  }
  function start() {
    if (started || !sb() || !uid()) return; started = true;
    connect();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(true); });
  }
  window.PLF = { start, add, accept, reject, row, wire, load, seen: id => { refreshOpen.id = id; } };
})();

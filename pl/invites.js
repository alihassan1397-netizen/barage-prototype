/* Pitlean: real ride invites between accounts (public.ride_invites, live over Realtime).
   The invited rider gets a bell notification + banner and picks Accept or Reject; the sender sees
   their real answer. A meetup pin dropped by either rider shows on the other's map. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const PEND_MS = 2 * 3600e3, ACC_MS = 12 * 3600e3;
  let started = false, ch = null, rows = [], prev = null;

  const rider = id => (X().RIDERS || []).find(r => r.id === id);
  const h = id => { const r = rider(id); return '@' + (r ? r.handle : 'rider'); };
  const LV = () => X().LV;
  function note(k, rid, read) {
    const S = X().S; S.notifs = S.notifs || [];
    S.notifs = S.notifs.filter(n => !(n.rid === rid && /^r(inv|acc|rej)$/.test(n.k)));
    S.notifs.unshift({ id: k + '-' + rid.slice(0, 8) + Date.now().toString(36), k, rid, t: Date.now(), read: !!read });
  }
  function ping(id, title, body) {
    const r = rider(id);
    try { banner({ kind: 'Ride invite', title, body, img: (r && X().safeImg(r.avatar)) || X().DEFAV, tap: () => openNotifs() }); } catch (_) { toast(title); }
  }
  function live(r) {
    const age = Date.now() - Date.parse(r.status === 'pending' ? r.created_at : r.updated_at);
    return r.status === 'pending' ? age < PEND_MS : r.status === 'accepted' ? age < ACC_MS : age < PEND_MS;
  }
  function apply(fresh) {
    const me = uid(), lv = LV(), S = X().S; if (!me || !lv || !S) return;
    const st = {}, pin = {};
    for (const r of rows) {
      if (!live(r)) continue;
      const out = r.from_id === me, other = out ? r.to_id : r.from_id;
      const s = r.status === 'pending' ? (out ? 'invited' : 'in') : r.status === 'accepted' ? 'accepted' : out ? 'rej' : null;
      if (!s) continue;
      if (st[other] === 'accepted') continue; /* an accepted invite either way wins */
      st[other] = s;
      if (r.status === 'accepted' && r.pin_lat != null) pin[other] = { lat: r.pin_lat, lng: r.pin_lng, name: 'Meetup pin', by: r.pin_by };
    }
    const was = prev || {};
    let bell = false;
    for (const id in st) {
      if (isBlk(id)) continue;
      if (st[id] === 'in' && was[id] !== 'in') { note('rinv', id); bell = true; if (fresh) ping(id, h(id) + ' invited you to ride', 'Tap to accept or reject'); }
      if (st[id] === 'accepted' && was[id] === 'invited') { note('racc', id); bell = true; if (fresh) ping(id, h(id) + ' accepted your ride invite', 'Navigate to them or drop a meetup pin'); }
      if (st[id] === 'rej' && was[id] === 'invited') { note('rrej', id, true); if (fresh) toast(h(id) + " can't ride right now"); }
    }
    /* invites that were answered elsewhere, cancelled or expired leave the bell */
    S.notifs = (S.notifs || []).filter(n => n.k !== 'rinv' || st[n.rid] === 'in');
    prev = st;
    lv.inv = {}; for (const id in st) if (st[id] !== 'rej') lv.inv[id] = st[id];
    /* meetup pin from the other rider */
    const pinId = Object.keys(pin).find(id => lv.inv[id] === 'accepted');
    if (pinId) { const p = pin[pinId]; if (!lv.pin || lv.pin.lat !== p.lat || lv.pin.lng !== p.lng) { lv.pin = { lat: p.lat, lng: p.lng, name: 'Meetup pin' }; lv.pinFor = pinId; if (fresh && p.by && p.by !== me) ping(pinId, h(pinId) + ' dropped a meetup pin', 'Open the Live map to see it'); redrawMap(); } }
    else if (lv.pin && lv.pinFor && rows.some(r => (r.from_id === lv.pinFor || r.to_id === lv.pinFor) && r.status === 'accepted' && r.pin_lat == null && r.pin_by)) { lv.pin = null; redrawMap(); }
    save(); if (typeof bellUpd === 'function') bellUpd();
    if (document.getElementById('ntfL') && typeof ntfDraw === 'function') ntfDraw();
    if (lv.sel && was[lv.sel] !== st[lv.sel]) { try { riderPop(lv.sel); } catch (_) {} }
    if (bell && X().VIEW === 'live') redrawMap();
  }
  function redrawMap() { try { if (X().VIEW === 'live') rLive(); } catch (_) {} }
  async function load(fresh) {
    const c = sb(); if (!c || !uid()) return;
    const { data, error } = await c.from('ride_invites').select('from_id,to_id,status,pin_lat,pin_lng,pin_by,created_at,updated_at'); if (error) return;
    rows = data || [];
    if (rows.some(r => !rider(r.from_id === uid() ? r.to_id : r.from_id)) && window.PLC) await PLC.refreshRiders();
    apply(fresh);
  }
  async function invite(id) {
    const c = sb(), me = uid(); if (!c || !me) return;
    const lv = LV(); if (lv.inv[id] === 'in') return answer(id, true);
    lv.inv[id] = 'invited'; try { riderPop(id); } catch (_) {}
    const ex = rows.find(r => r.from_id === me && r.to_id === id);
    const q = ex ? c.from('ride_invites').update({ status: 'pending' }).eq('from_id', me).eq('to_id', id)
                 : c.from('ride_invites').insert({ to_id: id });
    const { error } = await q;
    if (error) { delete lv.inv[id]; try { riderPop(id); } catch (_) {} toast(/row-level/.test(error.message) ? "You can't invite this rider" : 'Invite not sent. Check your connection'); return; }
    toast('Invite sent to ' + h(id) + '. Waiting for their answer');
    load(false);
  }
  async function answer(id, ok) {
    const c = sb(), me = uid(); if (!c || !me) return;
    const { error } = await c.from('ride_invites').update({ status: ok ? 'accepted' : 'rejected' }).eq('from_id', id).eq('to_id', me).eq('status', 'pending');
    if (error) { toast('Could not answer. Check your connection'); return; }
    X().S.notifs = (X().S.notifs || []).filter(n => !(n.k === 'rinv' && n.rid === id));
    if (ok) note('racc2', id, true);
    toast(ok ? "You're riding with " + h(id) + '. Navigate to them or drop a meetup pin' : 'Invite declined');
    await load(false);
  }
  async function pin(id, p) {
    const c = sb(), me = uid(); if (!c || !me || !id) return;
    const v = { pin_lat: p ? p.lat : null, pin_lng: p ? p.lng : null, pin_by: me };
    const r = rows.find(x => x.status === 'accepted' && ((x.from_id === me && x.to_id === id) || (x.from_id === id && x.to_id === me)));
    if (!r) return;
    const { error } = await c.from('ride_invites').update(v).eq('from_id', r.from_id).eq('to_id', r.to_id);
    if (error) toast('Could not share the pin. Check your connection'); else load(false);
  }
  function connect() {
    const c = sb(), me = uid(); if (!c || !me || ch) return;
    ch = c.channel('ri:' + me)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ride_invites', filter: 'to_id=eq.' + me }, () => load(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ride_invites', filter: 'from_id=eq.' + me }, () => load(true))
      .subscribe(s => { if (s === 'SUBSCRIBED') load(prev !== null); if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') { const o = ch; ch = null; try { c.removeChannel(o); } catch (_) {} setTimeout(connect, 3000); } });
  }
  /* bell rows */
  function row(n, r) {
    const e = X().esc;
    if (n.k === 'rinv') return { txt: `<b>@${e(r.handle)}</b> invited you to ride.`, btns: `<div class="nb"><button class="btn sm pri" data-ria="${r.id}" type="button">Accept</button><button class="btn sm" data-rir="${r.id}" type="button">Reject</button><button class="btn sm" data-vp="${r.id}" type="button">View profile</button></div>` };
    if (n.k === 'racc') return { txt: `<b>@${e(r.handle)}</b> accepted your ride invite.`, btns: `<div class="nb"><button class="btn sm pri" data-rim="${r.id}" type="button">Show on map</button></div>` };
    if (n.k === 'racc2') return { txt: `You're riding with <b>@${e(r.handle)}</b>.`, btns: `<div class="nb"><button class="btn sm" data-rim="${r.id}" type="button">Show on map</button></div>` };
    if (n.k === 'rrej') return { txt: `<b>@${e(r.handle)}</b> can't ride right now.`, btns: '' };
    return null;
  }
  function wire(L) {
    L.querySelectorAll('[data-ria]').forEach(b => b.onclick = () => { b.disabled = true; answer(b.dataset.ria, true); });
    L.querySelectorAll('[data-rir]').forEach(b => b.onclick = () => { b.disabled = true; answer(b.dataset.rir, false); });
    L.querySelectorAll('[data-rim]').forEach(b => b.onclick = () => { closeSheet(); showOnMap(b.dataset.rim); });
  }
  function hookBell() {
    const F = window.PLF; if (!F || F._ri) return; F._ri = 1;
    const r0 = F.row, w0 = F.wire;
    F.row = (n, r) => row(n, r) || r0(n, r);
    F.wire = L => { w0(L); wire(L); };
  }
  function start() {
    if (started || !sb() || !uid() || !LV()) return; started = true;
    hookBell(); connect();
    setInterval(() => { if (rows.length) apply(false); }, 60000); /* expiry */
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(true); });
  }
  window.PLI = { start, invite, answer, pin, load };
})();

/* Public ride details (Ali 07:58Z Dec 19): "everyone should be able to tap others' rides and see details just like
   we can of our own rides, if the other person has chosen to make rides public".
   - Publish: when "Show rides on profile" is on, this phone copies its 12 most recent real rides (route, stats,
     laps, photo links) into public.pub_rides after each sync. Switching it off deletes them. Only changed rides upload.
   - View: tapping a ride on another rider's profile fetches that row and opens the normal Ride log, read only.
   Server rules: only the owner writes; signed-in riders read, except blocked pairs and riders who hide rides. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const N = 12, LK = 'pl:pubr';
  let cache = {}; try { cache = JSON.parse(localStorage.getItem(LK) || '{}') || {}; } catch (_) { cache = {}; }
  const keep = () => { try { localStorage.setItem(LK, JSON.stringify(cache)); } catch (_) {} };
  const rid = r => String(r.id).slice(0, 24);
  const num = (v, d) => { v = +v; return isFinite(v) ? Math.round(v * d) / d : 0; };

  function build(r, S) {
    const pl = (S.places || []).find(p => p.id === r.place), bk = (S.bikes || []).find(b => b.id === r.bike);
    const url = window.PLS && PLS.url;
    const photos = (r.photos || []).slice(-12).map(ph => ({ id: String(ph.id || '').slice(0, 24), src: url ? url(ph.src, 'r') : '', t: +ph.t || 0 })).filter(p => p.src);
    let track = Array.isArray(r.track) ? r.track : [];
    /* keep a row well under the server's size cap: thin very long routes */
    while (track.length > 9000) track = track.filter((_, i) => i % 2 === 0 || i === track.length - 1);
    return {
      id: rid(r), t0: +r.t0 || 0, km: num(r.km, 100), secs: Math.round(+r.secs || 0), avg: num(r.avg, 10), top: num(r.top, 10),
      leanL: Math.round(+r.leanL || 0), leanR: Math.round(+r.leanR || 0), g: r.g ? num(r.g, 100) : 0, mode: r.mode === 'track' ? 'track' : '',
      lv: r.lv ? 1 : 0, laps: Array.isArray(r.laps) ? r.laps.slice(0, 200).map(x => num(x, 100)) : [],
      at: ((pl && pl.name) || '').slice(0, 60), bk: ((bk && (bk.name || [bk.make, bk.model].filter(Boolean).join(' '))) || '').slice(0, 60),
      track, photos
    };
  }
  /* cheap fingerprint so unchanged rides are not uploaded again on every save */
  function sig(r, S) {
    const pl = (S.places || []).find(p => p.id === r.place), bk = (S.bikes || []).find(b => b.id === r.bike);
    const url = window.PLS && PLS.url, ph = (r.photos || []).slice(-12);
    return [r.t0, r.km, r.secs, r.top, r.leanL, r.leanR, r.g, r.lv, (r.track || []).length, (r.laps || []).length, pl && pl.name, bk && bk.name,
      ph.length, ph.filter(p => url && url(p.src, 'r')).length].join('|');
  }

  let busy = false, again = false, lastRun = 0, tmr = 0;
  function publish(S) {
    if (!S) return;
    if (busy || Date.now() - lastRun < 15000) { again = S; clearTimeout(tmr); tmr = setTimeout(() => { const s = again; again = false; s && publish(s); }, 16000); return; }
    run(S).catch(() => {});
  }
  async function run(S) {
    const c = sb(), me = uid(); if (!c || !me || !S.me) return;
    busy = true; lastRun = Date.now();
    try {
      const mine = cache[me] = cache[me] || {};
      if (S.me.rideVis === 'hidden') {
        if (mine._hid) return;
        const { error } = await c.from('pub_rides').delete().eq('user_id', me);
        if (!error) { cache[me] = { _hid: 1 }; keep(); }
        return;
      }
      delete mine._hid;
      const L = (S.rides || []).filter(r => r && !r.sample && !r.demo && r.id != null).sort((a, b) => b.t0 - a.t0).slice(0, N);
      const ids = new Set(L.map(rid));
      for (const r of L) {
        const k = rid(r), s = sig(r, S); if (mine[k] === s) continue;
        const { error } = await c.from('pub_rides').upsert({ user_id: me, rid: k, t0: +r.t0 || 0, data: build(r, S), updated_at: new Date().toISOString() });
        if (!error) { mine[k] = s; keep(); }
      }
      /* rides that fell out of the newest 12 (or were deleted) stop being public */
      const old = Object.keys(mine).filter(k => k[0] !== '_' && !ids.has(k));
      const known = mine._all ? 1 : 0;
      if (old.length || !known) {
        let q = c.from('pub_rides').delete().eq('user_id', me);
        if (ids.size) q = q.not('rid', 'in', '(' + [...ids].map(x => '"' + x.replace(/["\\]/g, '') + '"').join(',') + ')');
        const { error } = await q;
        if (!error) { old.forEach(k => delete mine[k]); mine._all = 1; keep(); }
      }
    } finally { busy = false; }
  }

  /* ---------- viewing someone else's ride ---------- */
  /* rider profiles (.rpg) sit at z 76, so the Ride log opened from one goes above it; its photo viewer above that */
  const st = document.createElement('style');
  st.textContent = `.upg.rlpub{z-index:80!important}body:has(.rpg) .upg.prpg{z-index:82!important}body:has(.rlpub) .phv{z-index:85!important}.rlwho{color:var(--ink,#fff);font-weight:700}`;
  document.head.append(st);
  let opening = 0;
  async function open(who, id) {
    const c = sb(); if (!c || !who || !id) return;
    /* opening other riders' ride details is a Pro (fam) feature, like full detail on your own (Ali 08:35Z Dec 19) */
    if (window.PRO && !PRO.is()) { PRO.paywall('others'); return; }
    const tag = ++opening, toast = X().toast || (() => {});
    if (navigator.onLine === false) { toast("You're offline. Ride details need a connection."); return; }
    const t = setTimeout(() => { if (tag === opening) toast('Loading ride…'); }, 350);
    let data = null, error = null;
    try { ({ data, error } = await c.from('pub_rides').select('data').eq('user_id', who).eq('rid', String(id).slice(0, 24)).maybeSingle()); } catch (e) { error = e; }
    clearTimeout(t); if (tag !== opening) return;
    const R = (X().RIDERS || []).find(x => x.id === who), h = R ? R.handle : '';
    if (error) { toast("Couldn't load this ride. Try again."); return; }
    if (!data || !data.data) { toast(h ? `@${h} hasn't shared this ride's details yet` : "This ride's details aren't shared"); return; }
    const d = data.data;
    const r = { ...d, id: 'pub:' + who + ':' + d.id, track: Array.isArray(d.track) ? d.track : [], laps: Array.isArray(d.laps) ? d.laps : [],
      photos: (d.photos || []).filter(p => p && window.PLS && PLS.isMedia(p.src)), _pub: { uid: who, handle: h } };
    if (typeof window.rideSheet !== 'function') return;
    window.rideSheet.tmp = r; window.rideSheet(r.id);
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-plride]'); if (!t || e.target.closest('img[data-plv]')) return;
    e.stopPropagation(); open(t.dataset.who, t.dataset.plride);
  }, true);

  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest && e.target.closest('[data-plride]'); if (!t) return;
    e.preventDefault(); open(t.dataset.who, t.dataset.plride);
  });

  /* a ride deleted by its owner leaves the public list now, not only at the next sync */
  function drop(id) {
    const c = sb(), me = uid(); if (!c || !me || id == null) return;
    const k = String(id).slice(0, 24);
    c.from('pub_rides').delete().eq('user_id', me).eq('rid', k).then(({ error }) => { if (!error && cache[me]) { delete cache[me][k]; keep(); } }, () => {});
  }
  window.PLR = Object.assign(window.PLR || {}, { publish, open, drop }); /* PLR is shared with chatreq.js and reports.js: add to it, never replace it */
})();

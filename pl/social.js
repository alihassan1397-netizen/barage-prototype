/* Pitlean social: what other riders can see of you, and what you see of them.
   - Live map: riders in Visible mode share their position (public.live_pos, Realtime). Ghost = row deleted.
     Speed is only sent when "Speed" is shared. Blocks hide riders both ways (server rule).
   - Photos: profile picture, bike photos and ride photos go to the public "media" bucket
     (each rider writes only their own folder) and their links go into profiles.pub, so everyone sees them.
   - Profiles of real riders show their bike photos and recent rides instead of sample rows. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CFG = window.PITLEAN_CONFIG || {};
  const BASE = (CFG.supabaseUrl || '').replace(/\/$/, '');
  const MEDIA = BASE + '/storage/v1/object/public/media/';
  const isMedia = u => typeof u === 'string' && !!BASE && u.startsWith(MEDIA) && /^[A-Za-z0-9/_.-]+$/.test(u.slice(MEDIA.length));

  /* ================= photos ================= */
  const MK = 'pl:media';
  let known = {}; try { known = JSON.parse(localStorage.getItem(MK) || '{}'); } catch (_) { known = {}; }
  const busy = new Set();
  function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i += 7) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + s.length.toString(36); }
  function urlFor(dataUrl, tag) {
    if (typeof dataUrl !== 'string') return '';
    if (isMedia(dataUrl)) return dataUrl;
    if (!dataUrl.startsWith('data:image/')) return '';
    const k = hash(dataUrl); if (known[k]) return known[k];
    if (!busy.has(k)) upload(k, dataUrl, tag);
    return '';
  }
  async function upload(k, dataUrl, tag) {
    const c = sb(), me = uid(); if (!c || !me) return; busy.add(k);
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${me}/${tag}-${k}.${ext}`;
      const { error } = await c.storage.from('media').upload(path, blob, { cacheControl: '31536000', upsert: false, contentType: blob.type || 'image/jpeg' });
      if (error && !/exists|Duplicate/i.test(error.message)) throw error;
      known[k] = MEDIA + path; try { localStorage.setItem(MK, JSON.stringify(known)); } catch (_) {}
      if (typeof X().S !== 'undefined' && X().S) PL.sync(X().S); /* pushes the new links to the public profile */
    } catch (_) { setTimeout(() => busy.delete(k), 30000); return; }
    busy.delete(k);
  }
  /* extra public profile fields, merged into profiles.pub by auth.js */
  function pubExtra(S) {
    const out = {};
    try {
      out.avatar = urlFor(S.me && S.me.avatar, 'a');
      out.bikePics = (S.bikes || []).filter(b => !b.sample).slice(0, 6).map(b => {
        const n = (b.name || [b.make, b.model].filter(Boolean).join(' ') || 'Bike').slice(0, 60);
        if (b.hide) return { n, hid: 1 }; /* hidden bikes: nothing but the name leaves this phone */
        const o = { n, p: urlFor(b.photo, 'b'), mk: (b.make || '').slice(0, 40), md: (b.model || '').slice(0, 60), y: +b.year || 0, c: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '' };
        try {
          const rs = typeof ridesOf === 'function' ? ridesOf(b.id).filter(r => !r.sample && !r.demo) : [];
          o.rides = rs.length; o.km = Math.round(rs.reduce((t, r) => t + (+r.km || 0), 0));
          o.lean = Math.round(Math.max(0, ...rs.map(r => Math.max(+r.leanL || 0, +r.leanR || 0))));
          if (typeof odoNow === 'function') o.odo = Math.round(odoNow(b.id).km || 0);
          if (typeof medalList === 'function') o.med = medalList(rs).map(m => ({ id: m.id, v: Math.round((+m.val || 0) * 10) / 10, g: m.got ? 1 : 0, a: m.got ? (+m.at || 0) : 0 })).slice(0, 40);
        } catch (_) {}
        return o;
      });
      const places = {}; (S.places || []).forEach(p => places[p.id] = p.name);
      out.recent = (S.rides || []).filter(r => !r.sample && !r.demo).sort((a, b) => b.t0 - a.t0).slice(0, 12).map(r => ({
        id: String(r.id).slice(0, 24), t: r.t0, km: Math.round((+r.km || 0) * 10) / 10,
        lean: Math.round(Math.max(+r.leanL || 0, +r.leanR || 0)), at: (places[r.place] || '').slice(0, 60),
        ph: (r.photos || []).slice(-6).map(ph => urlFor(ph.src, 'r')).filter(Boolean)
      }));
      out.spdHide = !!(S.me && S.me.spdHide);
      /* Show rides on profile is ON for everyone by default (Ali 07:48Z Dec 19); only a rider who switches it off is hidden */
      if (S.me && S.me.rideVis === 'hidden') { out.recent = []; out.hideRides = 1; } else out.hideRides = 0;
    } catch (_) {}
    return out;
  }
  /* turn pub fields into rider fields (called by auth.js riders()) */
  function riderExtra(p) {
    return {
      avatar: isMedia(p.avatar) ? p.avatar : 'avatar/default.webp',
      bikePics: Array.isArray(p.bikePics) ? p.bikePics.filter(b => b && typeof b.n === 'string').map(b => ({ ...b, p: isMedia(b.p) ? b.p : '' })) : [],
      recent: Array.isArray(p.recent) ? p.recent.filter(r => r && r.t) : [],
      spdHide: !!p.spdHide,
      hideRides: p.hideRides ? 1 : 0
    };
  }

  /* ================= profile pieces for real riders ================= */
  const css = `
  .plbk{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-top:12px}
  .plbk div{border-radius:16px;overflow:hidden;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
  .plbk img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;cursor:zoom-in}
  .plbk .ph0{aspect-ratio:4/3;display:grid;place-items:center;color:var(--dim,#666);font-size:28px}
  .plbk b{display:block;padding:8px 10px;font-size:14px}
  .plrp{display:flex;gap:6px;margin-top:8px;overflow-x:auto}
  .plrp img{width:64px;height:64px;border-radius:10px;object-fit:cover;flex:none;cursor:zoom-in}
  .plvw{position:fixed;inset:0;z-index:600;background:rgba(0,0,0,.94);display:grid;place-items:center;animation:plvI .2s}
  .plvw img{max-width:100%;max-height:100%;object-fit:contain}
  @keyframes plvI{from{opacity:0}}
  [data-plbk]{cursor:pointer}
  .plrow[data-plride]{cursor:pointer;transition:transform .15s}.plrow[data-plride]:active{transform:scale(.98)}.plchev{color:var(--dim,#777);flex:none;align-self:center}
  .plbv{position:fixed;inset:0;z-index:400;background:#050506;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(env(safe-area-inset-top) + 8px) 16px calc(env(safe-area-inset-bottom) + 28px);animation:plbvI .3s cubic-bezier(.22,1,.36,1) both;transition:transform .24s,opacity .24s}
  .plbv.out{transform:translateX(40%);opacity:0}
  body:has(.plbv) #modal{z-index:410!important} /* medal popup opens on top of the bike page, not behind it */
  @keyframes plbvI{from{transform:translateX(30%);opacity:0}}
  .plbv h1{margin:14px 0 2px}
  .plbvp{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:18px;display:block;margin-top:8px;background:rgba(255,255,255,.05)}
  .plbvp.ph{display:grid;place-items:center;font-size:48px;overflow:hidden;border:1px solid var(--line2,rgba(255,255,255,.1))}.plbvp.ph>*{width:100%;height:100%}
  .plbvh{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:60px 20px;color:var(--mut)}
  .plbvh span{font-size:40px}.plbvh b{color:var(--ink);font-size:18px}`;
  function bikesHTML(r) {
    const L = (r.bikePics && r.bikePics.length) ? r.bikePics : (r.bikes || []).map(n => ({ n, p: '' }));
    if (!L.length) return `<div class="empty" style="margin-top:12px">@${esc(r.handle)} hasn't added a bike yet.</div>`;
    return `<div class="plbk">${L.map((b, i) => `<div data-plbk="${i}" data-rid="${esc(r.id)}">${b.hid ? '<span class="ph0">🔒</span>' : b.p ? `<img src="${esc(b.p)}" alt="${esc(b.n)}" loading="lazy">` : '<span class="ph0">🏍️</span>'}<b>${esc(b.n)}</b></div>`).join('')}</div>`;
  }
  function ridesHTML(r) {
    const L = r.recent || [];
    if (!L.length) return `<div class="empty">No rides recorded yet.</div>`;
    return `<div class="list">${L.map(x => `<div class="li plrow" style="flex-wrap:wrap"${x.id ? ` data-plride="${esc(x.id)}" data-who="${esc(r.id)}" role="button" tabindex="0" aria-label="Open ride details"` : ''}><div class="th" style="width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,.06);display:grid;place-items:center;color:var(--dim)">${(typeof X().ICO !== 'undefined' && X().ICO.road) || ''}</div><div class="sp"><div class="t">${esc(x.at || 'Ride')}</div><div class="s">${esc(new Date(x.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))} · ${esc(x.km)} km${x.lean ? ' · ' + esc(x.lean) + '° lean' : ''}</div></div>${x.id ? '<svg class="plchev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>' : ''}${(x.ph || []).filter(isMedia).length ? `<div class="plrp" style="flex-basis:100%">${x.ph.filter(isMedia).map(u => `<img src="${esc(u)}" alt="Ride photo" data-plv loading="lazy">`).join('')}</div>` : ''}</div>`).join('')}</div>`;
  }
  function bikeView(rid, i) {
    const r = X().RIDERS && X().RIDERS.find(x => x.id === rid); if (!r) return;
    const b = (r.bikePics || [])[i] || { n: (r.bikes || [])[i] || 'Bike' };
    const el = document.createElement('section'); el.className = 'plbv'; el.setAttribute('data-scroll', ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', b.n);
    let body;
    if (b.hid) body = `<div class="plbvh"><span>🔒</span><b>@${esc(r.handle)} keeps this bike private</b><small>Only its name is shared.</small></div>`;
    else {
      const meta = [b.mk, b.md].filter(Boolean).join(' ') + (b.y ? ' · ' + b.y : '');
      const BAD = X().BADGES || [];
      const L = (b.med || []).map(m => { const d = BAD.find(x => x.id === m.id); return d ? { ...d, val: m.v, got: !!m.g, at: +m.a || Date.now(), pct: Math.min(100, (m.v / (d.goal || 1)) * 100) } : null; }).filter(Boolean);
      body = `${b.p ? `<img class="plbvp" src="${esc(b.p)}" alt="${esc(b.n)}" data-plv>` : `<div class="plbvp ph">${typeof defArt === 'function' ? defArt({ make: b.mk || b.n, model: b.md || '', color: b.c || '#ff2d3d' }, 2) : '🏍️'}</div>`}
        <h1>${esc(b.n)}</h1>${meta.trim() ? `<div class="mut">${esc(meta)}</div>` : ''}<div class="mut small">@${esc(r.handle)}'s bike</div>
        <div class="counters" style="margin-top:14px"><div><b>${b.odo != null ? Number(b.odo).toLocaleString() : '–'}<small class="mut" style="font-size:14px"> km</small></b><span>odometer</span></div><div><b>${+b.rides || 0}</b><span>rides</span></div><div><b>${Number(+b.km || 0).toLocaleString()}</b><span>km ridden</span></div><div><b>${+b.lean || 0}°</b><span>max lean</span></div></div>
        <h2>Achievements</h2>${L.length && typeof medalsHTML === 'function' ? `<div class="plbvm">${medalsHTML(L)}</div>` : '<div class="empty">No achievements shared yet.</div>'}`;
      el._L = L;
    }
    el.innerHTML = `<div class="rpgt"><button class="ibtn glass" type="button" aria-label="Back" data-x><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button><span>Bike</span></div>${body}`;
    document.body.append(el);
    try { const m = el.querySelector('.plbvm'); if (m && typeof bindMedals === 'function') bindMedals(m, el._L); } catch (_) {}
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 240); };
    el.querySelector('[data-x]').onclick = close;
    let x0 = null; el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => { if (x0 != null && x0 < 40 && e.changedTouches[0].clientX - x0 > 80) close(); x0 = null; }, { passive: true });
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-plbk]'); if (!t || (e.target.closest('img[data-plv]'))) return;
    e.stopPropagation(); bikeView(t.dataset.rid, +t.dataset.plbk);
  }, true);
  document.addEventListener('click', e => {
    const im = e.target.closest && e.target.closest('img[data-plv]'); if (!im) return;
    e.stopPropagation(); const v = document.createElement('div'); v.className = 'plvw'; v.innerHTML = `<img src="${esc(im.src)}" alt="">`; v.onclick = () => v.remove(); document.body.append(v);
  }, true);

  /* ================= live positions ================= */
  const others = new Map(); /* id -> {a:{lat,lng,t}, b:{lat,lng,t}, spd, riding, seen} */
  let ch = null, lastSent = null, lastSentT = 0, sharing = false, ghostHint = false, wasRiding = false, wasVis = false;
  function myPos() {
    try {
      if (typeof X().R !== 'undefined' && X().R.on && !X().R.demo && X().R.last && X().R.last.pt) return { lat: X().R.last.pt[0], lng: X().R.last.pt[1], spd: (X().R.speed || 0) * 3.6, riding: true };
    } catch (_) {}
    return (typeof X().myLive !== 'undefined' && X().myLive && isFinite(X().myLive.lat)) ? { lat: X().myLive.lat, lng: X().myLive.lng, spd: 0, riding: riding() } : null;
  }
  function riding() { try { return !!(X().R && X().R.on && !X().R.test); } catch (_) { return false; } }
  async function share() {
    if (window.PLSpec && PLSpec.desk()) return; /* computers are spectators, never on the map */
    const c = sb(), me = uid(); if (!c || !me || typeof X().S === 'undefined' || !X().S || !X().S.me) return;
    const vis = !!(X().S.me.live && X().S.me.live.on);
    const r = riding();
    if (r && !wasRiding && !vis && !ghostHint) {
      ghostHint = true;
      try { banner({ kind: 'Live map', title: "You're in Ghost mode", body: 'Other riders can\'t see you. Tap to go Visible.', tap: () => { X().S.me.live = { on: true, who: 'all' }; save(); toast('Visible: riders can see you live'); if (X().VIEW === 'live' && typeof render === 'function') render(); } }); } catch (_) {}
    }
    wasRiding = r;
    if (vis && !wasVis) { lastSent = null; try { if (!X().myLive && typeof lvMeWatch === 'function') lvMeWatch(1); } catch (_) {} }
    wasVis = vis;
    if (!vis) { if (sharing) { sharing = false; lastSent = null; await c.from('live_pos').delete().eq('user_id', me).then(() => {}, () => {}); } return; }
    const p = myPos(); if (!p) return;
    const now = Date.now(), moved = lastSent ? (typeof X().hav === 'function' ? X().hav([lastSent.lat, lastSent.lng], [p.lat, p.lng]) : 99) : 1e9;
    const every = p.riding ? 2500 : 20000;
    if (lastSent && now - lastSentT < every && moved < 15) return;
    if (lastSent && now - lastSentT < 2000) return;
    lastSent = p; lastSentT = now; sharing = true;
    const row = { user_id: me, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), spd: X().S.me.spdHide ? null : Math.round(Math.max(0, p.spd || 0)), riding: !!p.riding };
    const { error } = await c.from('live_pos').upsert(row);
    if (error) { lastSent = null; }
  }
  function put(row) {
    const me = uid(); if (!row || row.user_id === me) return;
    if (typeof isBlk === 'function' && isBlk(row.user_id)) return;
    const t = Date.parse(row.updated_at) || Date.now(), o = others.get(row.user_id), now = performance.now();
    const cur = o ? pos(o, now) : null;
    others.set(row.user_id, { a: cur || { lat: row.lat, lng: row.lng }, b: { lat: row.lat, lng: row.lng }, t0: now, dur: cur ? 2400 : 1, spd: row.spd, riding: row.riding, seen: Date.now(), ts: t });
    if (!X().RIDERS.some(r => r.id === row.user_id) && window.PLC) PLC.refreshRiders();
  }
  function pos(o, now) { const f = Math.min(1, (now - o.t0) / o.dur); return { lat: o.a.lat + (o.b.lat - o.a.lat) * f, lng: o.a.lng + (o.b.lng - o.a.lng) * f }; }
  async function pull() {
    const c = sb(); if (!c || !uid()) return;
    const { data, error } = await c.from('live_pos').select('user_id,lat,lng,spd,riding,updated_at'); if (error) return;
    feedOk = Date.now();
    const ids = new Set();
    for (const r of data || []) { if (r.user_id === uid()) continue; ids.add(r.user_id); const o = others.get(r.user_id); if (!o || (Date.parse(r.updated_at) || 0) > o.ts) put(r); else o.seen = Date.now(); }
    for (const k of [...others.keys()]) if (!ids.has(k)) others.delete(k);
  }
  /* live feed health for the ride screen's network chip: realtime channel joined + a recent good read */
  let feedSub = false, feedOk = 0;
  function feed() { return { on: started, sub: feedSub, ok: feedOk }; }
  function connect() {
    const c = sb(); if (!c || ch) return;
    const me2 = c.channel('live-pos'); ch = me2; me2
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_pos' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.user_id; if (id) others.delete(id); return; }
        put(p.new);
      })
      .subscribe(st => {
        if (st === 'SUBSCRIBED') { feedSub = true; pull(); }
        else if ((st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') && ch === me2) { feedSub = false; ch = null; try { c.removeChannel(me2); } catch (_) {} setTimeout(connect, 3000); }
      });
  }
  /* list in the same shape the map uses for riders */
  function list() {
    const now = performance.now(), out = [];
    for (const [id, o] of others) {
      if (Date.now() - o.ts > 180000 && Date.now() - o.seen > 180000) { others.delete(id); continue; }
      if (typeof isBlk === 'function' && isBlk(id)) continue;
      const r = X().RIDERS.find(x => x.id === id); if (!r) continue;
      const p = pos(o, now);
      out.push({ id, name: r.name, h: r.handle, top: r.top || 0, to: '', ini: (r.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2), color: r.color, lat: p.lat, lng: p.lng, spd: !o.riding ? 0 : o.spd == null ? null : o.spd, ph: 0, real: 1, riding: o.riding });
    }
    return out;
  }
  function hid(id) { const o = others.get(id); if (o && o.spd == null) return true; const r = X().RIDERS.find(x => x.id === id); return !!(r && r.spdHide); }

  let started = false;
  function start() {
    if (started || !sb() || !uid()) return; started = true;
    connect(); pull(); share();
    setInterval(share, 1000);
    /* realtime pushes changes at once; a light re-check every 4 s catches anything a dropped connection missed */
    setInterval(() => { if (document.visibilityState === 'visible') pull(); }, 4000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { pull(); lastSent = null; share(); } });
    window.addEventListener('online', () => { if (!ch) connect(); pull(); lastSent = null; share(); });
    window.addEventListener('offline', () => { feedOk = 0; });
    window.addEventListener('pagehide', () => { /* keep the row: it fades out after 3 minutes; Ghost deletes it at once */ });
  }

  { const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).append(st); }
  window.PLS = { start, pubExtra, riderExtra, bikesHTML, ridesHTML, isMedia, MEDIA, url: urlFor };
  window.PLL = { list, has: id => others.has(id), hid, feed };
})();

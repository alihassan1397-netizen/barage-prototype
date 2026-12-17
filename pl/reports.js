/* Pitlean map reports: press and hold the Live map, slide onto Speed-cam, Head-tap or Crash, let go (Red light cam: yellow button only).
   Speed cameras wait for admin approval. Head-taps and crashes go live at once and expire;
   riders passing by can answer "Still there" or "Not there". */
(function () {
  'use strict';
  const KINDS = {
    cam: { label: 'Speed-cam', icon: 'pl/ic/cam.webp' },
    red: { label: 'Red light cam', icon: 'pl/ic/red.webp' },
    tap: { label: 'Head-tap', icon: 'pl/ic/tap.webp' },
    crash: { label: 'Crash', icon: 'pl/ic/crash.webp' }
  };
  const ORDER = ['cam', 'red', 'tap', 'crash'];
  const HOLD = ['cam', 'tap', 'crash'];   // Ali 09:41Z Dec 16: press-and-hold menu has no Red light cam (yellow button keeps it)
  // cameras (speed + red light) wait for admin approval, never expire, no votes, only the admin deletes them
  const CAM = k => k === 'cam' || k === 'red';
  /* approved camera reports use the map-data camera dots (Ali 12:54Z Dec 17); pending ones keep the dashed marker for the admin */
  const glCam = r => CAM(r.kind) && r.status === 'live';
  const HOLD_MS = 450, MOVE_TOL = 10, PASS_M = 180, ASK_SECS = 15;
  const sb = () => window.PL && PL.client;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => { const e = document.getElementById('toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
  const hav = (a, b, c, d) => { const R = 6371e3, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r, h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const ago = t => { const m = Math.round((Date.now() - Date.parse(t)) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };

  const css = `
  #lvMap{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
  .plrm{position:fixed;inset:0;z-index:380;pointer-events:none;touch-action:none}
  .plrm .dot{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:#ff2d3d;box-shadow:0 0 0 6px rgba(255,45,61,.25);animation:plrP .25s ease-out}
  .plrm .opt{position:absolute;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;background:#0c0c0e;box-shadow:0 6px 18px rgba(0,0,0,.55);
    transform:scale(.3);opacity:0;transition:transform .18s cubic-bezier(.34,1.5,.5,1),opacity .14s}
  .plrm.on .opt{transform:scale(1);opacity:1}
  .plrm .opt img{width:100%;height:100%;display:block;border-radius:50%}
  .plrm .opt.hov{transform:scale(1.28)}
  .plrm .tip{position:absolute;transform:translate(-50%,-100%);margin-top:-50px;background:#f4f4f5;color:#0c0c0e;font:700 13px/1 Barlow,-apple-system,system-ui,sans-serif;
    letter-spacing:.04em;padding:7px 10px;border-radius:10px;white-space:nowrap;opacity:0;transition:opacity .12s}
  .plrm .tip.on{opacity:1}
  @keyframes plrP{from{transform:scale(.2)}}
  /* Ali 16 Dec: under the three icons, a rounded "Suggest a place" button (slide onto it and let go) */
  .plrm .sug{position:absolute;transform:translate(-50%,-50%) scale(.6);opacity:0;padding:0 20px;height:46px;border-radius:16px;background:#f1f1f3;color:#0b0b0d;display:flex;align-items:center;gap:8px;
    font:700 15px/1 var(--sans,Inter,-apple-system,system-ui,sans-serif);white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.55);transition:transform .2s cubic-bezier(.34,1.5,.5,1) .04s,opacity .14s .04s}
  .plrm.on .sug{transform:translate(-50%,-50%) scale(1);opacity:1}
  .plrm .sug.hov{transform:translate(-50%,-50%) scale(1.12);background:#fff}
  .plrm .sug svg{width:18px;height:18px}
  .plrk{width:36px;height:36px;cursor:pointer;position:relative;--rc:#ff2d3d}
  .plrk.k-tap{--rc:#2f8cff}.plrk.k-red{--rc:#ff6a00}.plrk.k-crash{--rc:#ff2d3d}
  .plrk img{width:100%;height:100%;border-radius:50%;display:block;pointer-events:none;background:#0c0c0e;box-shadow:0 3px 10px rgba(0,0,0,.6);transform:scale(var(--cz,1));transform-origin:50% 50%}
  .plrk.pend{opacity:.55}.plrk.pend img{outline:2px dashed #f2b705;outline-offset:2px}
  /* near you: a ring pulses out of the icon (same pulse as rider dots) */
  .plrk.near::after{content:"";position:absolute;left:50%;top:50%;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:2px solid var(--rc);box-sizing:border-box;pointer-events:none;
    transform:scale(var(--cz,1));animation:plrkP 1.9s ease-out infinite}
  @keyframes plrkP{from{transform:scale(var(--cz,1));opacity:.9}to{transform:scale(calc(var(--cz,1)*2.4));opacity:0}}
  /* zoomed out (riders become green dots): reports become small coloured dots too */
  .m3dots .plrk{width:14px;height:14px}
  .m3dots .plrk img{display:none}
  .m3dots .plrk::before{content:"";position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;box-sizing:border-box;background:var(--rc);border:2px solid rgba(255,255,255,.85);box-shadow:0 0 10px 3px color-mix(in srgb,var(--rc) 70%,transparent)}
  .m3dots .plrk.k-crash::before{background:none;border:2.5px solid var(--rc)}
  .m3dots .plrk.near::after{width:12px;height:12px;margin:-6px 0 0 -6px;animation:rdPulse 1.9s ease-out infinite}
  @media (prefers-reduced-motion:reduce){.plrk.near::after{animation:none;opacity:0}}
  .plpass{touch-action:none;transition:transform .22s ease,opacity .22s ease}
  .plpass.drag{transition:none}
  .plpass{position:fixed;left:12px;right:12px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:360;background:rgba(14,14,16,.96);border:1px solid rgba(255,255,255,.1);
    border-radius:20px;padding:12px;display:flex;gap:12px;align-items:center;color:#f4f4f5;font:15px/1.3 Barlow,-apple-system,system-ui,sans-serif;
    box-shadow:0 10px 30px rgba(0,0,0,.6);animation:plrU .3s cubic-bezier(.2,.9,.25,1);overflow:hidden}
  @keyframes plrU{from{transform:translateY(30px);opacity:0}}
  .plpass img{width:46px;height:46px;border-radius:50%}
  .plpass .tx{flex:1;min-width:0}.plpass .tx b{display:block;font-size:16px}.plpass .tx span{color:#9b9ba3;font-size:13px}
  .plpass button{border:0;border-radius:12px;padding:10px 12px;font:inherit;font-weight:700;font-size:14px;cursor:pointer;color:#fff;background:#2c8a45}
  .plpass button.no{background:#3a3a40}
  .plpass .bar{position:absolute;left:0;bottom:0;height:3px;background:#ff2d3d;width:100%;transform-origin:left;animation:plrT linear forwards}
  @keyframes plrT{to{transform:scaleX(0)}}
  .pladm{position:absolute;z-index:6;left:12px;top:auto;bottom:220px;border:0;border-radius:14px;padding:8px 11px;background:#f2b705;color:#111;
    font:800 13px/1 Barlow,-apple-system,system-ui,sans-serif;letter-spacing:.04em;box-shadow:0 4px 14px rgba(0,0,0,.5);cursor:pointer}
  .plrpw{z-index:5}.plrpw .maplibregl-popup-content{background:rgba(14,14,16,.96);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:9px 10px;box-shadow:0 8px 24px rgba(0,0,0,.55)}
  .plrpw .maplibregl-popup-tip{display:none}
  .plrp{color:#f4f4f5;font:600 13px/1.25 Inter,-apple-system,system-ui,sans-serif;animation:plrpI .18s ease-out}
  @keyframes plrpI{from{opacity:0;transform:scale(.92)}}
  .plrp .hd{display:flex;gap:10px;align-items:center}.plrp .hd img{width:36px;height:36px;border-radius:50%;flex:none}
  .plrp b{display:block;font-size:14px;font-weight:700}.plrp span{display:block;color:#a1a1aa;margin-top:2px;max-width:210px}
  .plrp .bt{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
  .plrp button{outline:0;border:0;border-radius:999px;padding:7px 12px;font:inherit;font-weight:700;font-size:12px;cursor:pointer;color:#fff;background:#2c2c32}
  .plrp button.ok{background:#2c8a45}.plrp button.bad{background:#a3242f}.plrp button.adm{background:#f2b705;color:#111}.plrp button:disabled{opacity:.55}
  .plrp span.nt{color:#f2b705}
  .plrs{position:fixed;inset:0;z-index:390;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;font:15px/1.4 Barlow,-apple-system,system-ui,sans-serif;color:#f4f4f5}
  .plrs .pn{width:100%;max-width:520px;max-height:80vh;overflow:auto;background:#111114;border-radius:22px 22px 0 0;padding:16px 14px calc(16px + env(safe-area-inset-bottom));animation:plrU .3s}
  .plrs h3{margin:0 0 10px;font-size:20px}
  .plrs .rw{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px solid rgba(255,255,255,.07)}
  .plrs .rw img{width:40px;height:40px;border-radius:50%}
  .plrs .rw .tx{flex:1;min-width:0}.plrs .rw .tx span{display:block;color:#9b9ba3;font-size:13px}
  .plrs button{border:0;border-radius:11px;padding:9px 11px;font:inherit;font-weight:700;font-size:13px;cursor:pointer;color:#fff;background:#2c2c32;margin-left:4px}
  .plrs button.ok{background:#2c8a45}.plrs button.bad{background:#a3242f}
  .plrs .x{float:right;background:#2c2c32}
  .plrs .em{color:#9b9ba3;padding:12px 0}

  .plwarn{position:absolute;z-index:7;width:52px;height:52px;border-radius:50%;border:0;padding:0;cursor:pointer;background:#f2b705;color:#111;
    display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,.5);-webkit-tap-highlight-color:transparent;touch-action:none}
  .plwarn svg{width:28px;height:28px}
  .plwarn:active{transform:scale(.94)}
  .plwarn.ride,.plrc{position:absolute;z-index:60;border-radius:22px;padding:3px;background:rgba(20,8,10,.94);border:1px solid rgba(242,183,5,.55);box-shadow:none;
    transition:opacity .6s ease,transform .15s;flex-direction:column}
  .plwarn.ride .kn,.plrc .kn{flex:1;width:100%;border-radius:19px;background:#f2b705;color:#111;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}
  .plwarn.ride svg,.plrc svg{width:24px;height:24px}
  .plwarn.ride em,.plrc em{font:800 11px/1 Barlow,-apple-system,system-ui,sans-serif;font-style:normal;letter-spacing:.08em;text-transform:uppercase}
  .plwarn.ride.sdim,.plrc.sdim{opacity:.3}
  .plrc{border-color:rgba(255,255,255,.35);cursor:pointer;display:none;align-items:stretch}
  .plrc .kn{background:#f4f4f5;color:#111}
  .plrc:active,.plwarn.ride:active{transform:scale(.95)}
  #rec.mapv .rlive .rmb #rmRe{visibility:hidden!important;pointer-events:none!important}
  .plrm.q{pointer-events:auto;background:rgba(0,0,0,.35)}
  .plrm.q .opt{cursor:pointer}
  .plrm.q .lb{position:absolute;transform:translate(-50%,0);margin-top:38px;color:#fff;font:700 12px/1 Barlow,-apple-system,system-ui,sans-serif;letter-spacing:.04em;
    text-shadow:0 1px 4px #000;white-space:nowrap;pointer-events:none}
  .plrm.q .src{position:absolute;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:#f2b705;display:flex;align-items:center;justify-content:center;color:#111}
  .plrm.q .src svg{width:28px;height:28px}
  .plrp .plrwho{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;margin-top:10px;padding:8px 10px;border-radius:14px;background:#28282d;cursor:pointer}
  .plrp .plrwho[hidden]{display:none}
  .plrp .plrwho img{width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid #ff2d3d}
  .plrp .plrwho b{display:block;font:700 14px/1.2 var(--sans,Inter,sans-serif);color:#fff}
  .plrp .plrwho small{display:block;font:500 12px/1.2 var(--sans,Inter,sans-serif);color:#9a9aa2}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- data ---------- */
  let reports = [], admin = false, adminRows = [], map = null, ml = null, host = null;
  let flags = [];   // cam_flags rows: riders saying a camera is not there (own rows; admin sees all)
  const marks = new Map();
  async function load() {
    const c = sb(); if (!c || !PL.user) return;
    try {
      try { await c.rpc('settle_reports'); } catch (_) {}
      const { data, error } = await c.from('reports').select('id,kind,lat,lng,status,by_user,created_at,expires_at,yes,no').in('status', ['live', 'pending']).limit(1000);
      if (error) throw error;
      const now = Date.now();
      reports = (data || []).filter(r => !r.expires_at || Date.parse(r.expires_at) > now);
      if (admin) { const r = await c.rpc('admin_reports'); if (!r.error) adminRows = r.data || []; }
      try { const f = await c.from('cam_flags').select('cam,lat,lng,by_user').limit(2000); if (!f.error) flags = f.data || []; } catch (_) {}
      draw(); adminBtn();
    } catch (_) {}
  }
  async function add(kind, lat, lng) {
    const c = sb();
    if (!c) { toast('Reports need a Pitlean account'); return; }
    const { error } = await c.from('reports').insert({ kind, lat, lng });
    if (error) { toast(/too many/i.test(error.message) ? 'Too many reports. Try again later.' : 'Could not save the report'); return; }
    toast(CAM(kind) && !admin ? KINDS[kind].label + ' sent for approval' : KINDS[kind].label + ' added');
    load();
  }

  /* ---------- "not there" flags + admin removal of cameras (Ali 08:44Z Dec 17) ---------- */
  // key: 'o:<lat>,<lng>' for an OpenStreetMap camera, 'r:<id>' for a rider-reported one
  const flagN = key => flags.filter(f => f.cam === key).length;
  const flaggedByMe = key => !!PL.user && flags.some(f => f.cam === key && f.by_user === PL.user.id);
  const flagGroups = () => { const g = new Map(); for (const f of flags) { const x = g.get(f.cam) || { cam: f.cam, lat: f.lat, lng: f.lng, n: 0, t: f.created_at }; x.n++; g.set(f.cam, x); } return [...g.values()]; };
  async function flagCam(key, lat, lng) {
    const c = sb(); if (!c || !PL.user) { toast('Sign in to report this'); return false; }
    const { error } = await c.from('cam_flags').insert({ cam: key, lat, lng });
    if (error && !/duplicate/i.test(error.message)) { toast(/too many/i.test(error.message) ? 'Too many reports today' : 'Could not send that'); return false; }
    toast('Thanks. The admin will check it.'); await load(); return true;
  }
  async function clearFlags(key) { try { await sb().from('cam_flags').delete().eq('cam', key); } catch (_) {} }
  async function removeCam(key, lat, lng) {
    const c = sb(); if (!c || !admin) return false;
    let error;
    if (key.startsWith('r:')) ({ error } = await c.rpc('remove_report', { rid: key.slice(2) }));
    else { ({ error } = await c.from('cam_hidden').insert({ cam: key, lat, lng })); if (error && /duplicate/i.test(error.message)) error = null; }
    if (error) { toast('Could not remove it'); return false; }
    await clearFlags(key);
    if (key.startsWith('o:') && window.PLOSM && PLOSM.hide) PLOSM.hide(key);
    toast('Camera removed'); await load(); return true;
  }
  async function keepCam(key) { await clearFlags(key); toast('Kept on the map'); await load(); }

  /* ---------- markers ---------- */
  /* the ride screen map gets the same markers (Ali 15:25Z: a head-tap asked about mid-ride was not on the map) */
  let rmap = null; const rmarks = new Map();
  function draw() {
    if (rmap && !rmap.getContainer().isConnected) { rmarks.forEach(m => m.remove()); rmarks.clear(); rmap = null; }
    const gl = window.PLOSM && PLOSM.setRep;
    if (gl) PLOSM.setRep(reports.filter(glCam));
    if (map && ml) drawOn(map, marks);
    if (rmap && ml) drawOn(rmap, rmarks);
    nearMarks();
  }
  function drawOn(map, marks) {
    const seen = new Set();
    for (const r of reports) {
      if (window.PLOSM && PLOSM.setRep && glCam(r)) continue;   // drawn by osmspeed.js map layers instead
      seen.add(r.id);
      let m = marks.get(r.id);
      if (!m) {
        const el = document.createElement('div'); el.className = 'plrk k-' + r.kind + (r.status === 'pending' ? ' pend' : '');
        el.innerHTML = `<img src="${KINDS[r.kind].icon}" alt="${KINDS[r.kind].label}">`;
        el.addEventListener('click', e => { e.stopPropagation(); info(r.id, map); });
        m = new ml.Marker({ element: el, anchor: 'center' }).setLngLat([r.lng, r.lat]).addTo(map);
        marks.set(r.id, m);
      } else m.getElement().classList.toggle('pend', r.status === 'pending');
    }
    for (const [id, m] of marks) if (!seen.has(id)) { m.remove(); marks.delete(id); }
  }
  /* pulse only the reports close to you */
  const NEAR_M = 1500;
  function me() {
    if (fix && Date.now() - fix.t < 60000) return fix;
    try { if (typeof myLive !== 'undefined' && myLive && Date.now() - myLive.t < 60000) return myLive; } catch (_) {}
    return null;
  }
  function nearMarks() {
    const p = me();
    for (const r of reports) {
      const on = !!p && r.status === 'live' && hav(p.lat, p.lng, r.lat, r.lng) < NEAR_M;
      for (const mm of [marks, rmarks]) { const m = mm.get(r.id); if (m) m.getElement().classList.toggle('near', on); }
    }
  }
  setInterval(nearMarks, 3000);

  function sheet(html, wire) {
    const w = document.createElement('div'); w.className = 'plrs'; w.innerHTML = `<div class="pn">${html}</div>`;
    w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-x]')) w.remove(); });
    document.body.appendChild(w); wire && wire(w); return w;
  }
  /* tap a report = small floating card beside it (Ali 09:42Z Dec 16): no full sheet; a map drag or a tap outside closes it */
  let rpop = null;
  function info(id, onMap) {
    const r = reports.find(x => x.id === id); if (!r || !ml || !ml.Popup) return;
    const m = onMap || map; if (!m) return;
    const mine = PL.user && r.by_user === PL.user.id, a = adminRows.find(x => x.id === id);
    const sub = r.status === 'pending' ? 'Waiting for approval' : CAM(r.kind) ? 'Reported by a rider' : `${ago(r.created_at)} · ${r.yes} still there · ${r.no} not there`;
    const fk = 'r:' + r.id, fn = flagN(fk);
    const btns = (admin && r.status === 'pending' ? '<button class="ok" data-ap>Approve</button><button class="bad" data-rj>Reject</button>' : '') +
      (!admin && !mine && CAM(r.kind) && r.status === 'live' ? (flaggedByMe(fk) ? '<button disabled>Reported</button>' : '<button data-nt>Not there</button>') : '') +
      (admin || (mine && !CAM(r.kind)) ? '<button class="bad" data-rm>Delete</button>' : '');
    const el = document.createElement('div'); el.className = 'plrp';
    el.innerHTML = `<div class="hd"><img src="${KINDS[r.kind].icon}" alt=""><div><b>${KINDS[r.kind].label}</b><span>${esc(sub)}</span>` +
      `${CAM(r.kind) ? '<span class="lim"></span>' : ''}${admin && a ? `<span>by @${esc(a.username || '?')}</span>` : ''}${admin && fn ? `<span class="nt">${fn} ${fn === 1 ? 'rider says' : 'riders say'} it's not there</span>` : ''}</div></div>` +
      (r.kind === 'crash' && !mine ? '<button class="plrwho" data-who hidden></button>' : '') +
      (btns ? `<div class="bt">${btns}</div>` : '');
    if (CAM(r.kind) && window.PLOSM && PLOSM.limitAt) {
      const L = el.querySelector('.lim'); L.textContent = 'Checking speed limit…';
      PLOSM.limitAt(r.lat, r.lng, l => { L.textContent = l ? 'Speed limit ' + l + ' km/h' : 'Speed limit not mapped'; });
    }
    try { rpop && rpop.remove(); } catch (_) {}
    const pp = rpop = new ml.Popup({ closeButton: false, closeOnClick: true, closeOnMove: true, offset: 22, className: 'plrpw', maxWidth: '280px' })
      .setLngLat([r.lng, r.lat]).setDOMContent(el).addTo(m);
    const act = async (fn, args, msg) => { const { error } = await sb().rpc(fn, args); toast(error ? 'Could not do that' : msg); pp.remove(); load(); };
    const on = (q, f) => { const b = el.querySelector(q); if (b) b.onclick = e => { e.stopPropagation(); f(); }; };
    on('[data-ap]', () => act('review_report', { rid: id, approve: true }, KINDS[r.kind].label + ' approved'));
    on('[data-rj]', () => act('review_report', { rid: id, approve: false }, KINDS[r.kind].label + ' rejected'));
    on('[data-rm]', () => act('remove_report', { rid: id }, 'Deleted').then(() => clearFlags(fk)));
    on('[data-nt]', async () => { if (await flagCam(fk, r.lat, r.lng)) pp.remove(); });
    /* Ali 11:51Z: a crash shows who broadcast it; tap = their profile */
    const wb = el.querySelector('[data-who]');
    if (wb && window.PLCrash && PLCrash.who) PLCrash.who(r.by_user).then(rd => {
      if (!rd || !wb.isConnected) return;
      const av = window.avFor ? avFor(rd) : (rd.avatar || 'avatar/default.webp');
      wb.innerHTML = `<img src="${esc(av)}" alt=""><span><b>@${esc(rd.handle || 'rider')}</b><small>View profile</small></span>`; wb.hidden = false;
      wb.onclick = e => { e.stopPropagation(); pp.remove(); PLCrash.openProfile(rd.id); };
    });
  }

  /* ---------- admin ---------- */
  function adminBtn() {
    if (!host) return;
    let b = host.querySelector('.pladm');
    const n = adminRows.filter(r => r.status === 'pending').length + flagGroups().length + (window.PLA ? PLA.pending : 0);
    if (!admin) { b && b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'pladm'; b.onclick = adminList; host.appendChild(b); }
    b.textContent = n ? `Approvals · ${n}` : 'Admin';
    placeLive();
  }
  /* Admin (Ali's mockup 16 Dec): a page with the report's spot on a map and a "Map reports" card:
     Waiting / Reviewed tabs, each report with Location (View on map) and Dismiss / Approve. */
  let admTab = 'wait', admSel = null;
  function adminList() {
    if (!window.UI) return;
    const X = window.PLX || {};
    const MV = X.MapView;
    let mv = null;
    const flagRows = () => flagGroups().map(g => { const rep = g.cam.startsWith('r:') && reports.find(x => x.id === g.cam.slice(2));
      return { id: g.cam, flag: g, lat: g.lat, lng: g.lng, kind: rep ? rep.kind : 'cam', created_at: g.t, status: 'flag' }; });
    const rowsOf = t => t === 'nt' ? flagRows() : adminRows.filter(r => t === 'wait' ? r.status === 'pending' : r.status !== 'pending');
    const sel = () => { const L = rowsOf(admTab); return L.find(r => r.id === admSel) || L[0] || null; };
    const stat = r => r.status === 'pending' ? 'Pending' : r.status === 'live' ? 'Approved' : r.status === 'rejected' ? 'Dismissed' : esc(r.status || '');
    const item = r => r.flag ? flagItem(r) : `<div class="adi${sel() && sel().id === r.id ? ' on' : ''}" data-pick="${r.id}"><div class="adh"><b>${KINDS[r.kind].label}</b><span>${stat(r)}</span></div>
      <p>Reported on the live map${r.username ? ' by @' + esc(r.username) : ''} · ${ago(r.created_at)}</p>
      <button class="urow" type="button" data-go="${r.id}"><b>Location</b><span>View on map</span><i>${UI.I.chev}</i></button>
      ${r.status === 'pending' ? `<div class="b2row"><button class="btn" type="button" data-rj="${r.id}">Dismiss</button><button class="btn wh" type="button" data-ap="${r.id}">Approve</button></div>` : ''}</div>`;
    const flagItem = r => `<div class="adi${sel() && sel().id === r.id ? ' on' : ''}" data-pick="${esc(r.id)}"><div class="adh"><b>${r.id.startsWith('o:') ? 'Map camera' : KINDS[r.kind].label}</b><span>${r.flag.n} said not there</span></div>
      <p>${r.id.startsWith('o:') ? 'From OpenStreetMap' : 'Reported by a rider'}</p>
      <button class="urow" type="button" data-go="${esc(r.id)}"><b>Location</b><span>View on map</span><i>${UI.I.chev}</i></button>
      <div class="b2row"><button class="btn" type="button" data-keep="${esc(r.id)}">Keep</button><button class="btn wh" type="button" data-rmc="${esc(r.id)}">Remove camera</button></div></div>`;
    const body = () => { const L = rowsOf(admTab), nw = rowsOf('wait').length, nn = flagGroups().length;
      return `<div class="utabs"><button type="button" data-at="wait" class="${admTab === 'wait' ? 'on' : ''}">Waiting · ${nw}</button><button type="button" data-at="rev" class="${admTab === 'rev' ? 'on' : ''}">Reviewed</button><button type="button" data-at="nt" class="${admTab === 'nt' ? 'on' : ''}">Not there · ${nn}</button></div>
      <div class="adl">${L.map(item).join('') || `<p class="adem">${admTab === 'wait' ? 'Nothing waiting for approval. To delete a camera, tap it on the map.' : admTab === 'nt' ? 'No rider has said a camera is missing.' : 'Nothing reviewed yet.'}</p>`}</div>`; };
    const showSel = el => { const r = sel(); const lb = el.querySelector('#admL'); if (lb) lb.textContent = r ? 'Report location' : 'No report selected';
      if (mv && r) { mv.set({ pins: [{ lat: r.lat, lng: r.lng, k: '!', c: '#f2b705', n: KINDS[r.kind].label }] }); mv.o.fit = () => { mv.cx = X.MX ? X.MX(r.lng) : mv.cx; mv.cy = X.MY ? X.MY(r.lat) : mv.cy; mv.k = 2 ** 15.5; mv.req && mv.req(); }; mv.o.fit(); } };
    UI.page(`${UI.backBar('Live Map')}<div class="mapc admap" id="admM"><span class="mlbl" id="admL">Report location</span></div>
      <div class="ucard adcard"><span class="cap">Admin</span><h2 class="t3" style="margin:6px 0 18px!important">Map reports</h2><div id="admB">${body()}</div></div><div id="admP"></div>`, {
      wire: el => {
        window.PLA && PLA.adminCard(el.querySelector('#admP'), (lat, lng) => { UI.closeAll(); if (map) setTimeout(() => map.easeTo({ center: [lng, lat], zoom: 16, duration: 800 }), 300); });
        if (MV) { try { mv = new MV(el.querySelector('#admM')); window.mapControls && mapControls(el.querySelector('#admM'), mv); [60, 520].forEach(t => setTimeout(() => { mv && mv.resize && mv.resize(); showSel(el); }, t)); } catch (_) { mv = null; } }
        const act = async (fn, args, msg) => { const { error } = await sb().rpc(fn, args); toast(error ? 'Could not do that' : msg); await load(); redraw(); };
        const redraw = () => { el.querySelector('#admB').innerHTML = body(); bind(); showSel(el); };
        const bind = () => {
          el.querySelectorAll('[data-at]').forEach(b => b.onclick = () => { admTab = b.dataset.at; admSel = null; redraw(); });
          el.querySelectorAll('[data-pick]').forEach(b => b.onclick = e => { if (e.target.closest('button')) return; admSel = b.dataset.pick; redraw(); });
          el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const r = adminRows.find(x => x.id === b.dataset.go) || flagRows().find(x => x.id === b.dataset.go); UI.closeAll(); if (map && r) setTimeout(() => map.easeTo({ center: [r.lng, r.lat], zoom: 16, duration: 800 }), 300); });
          el.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => act('review_report', { rid: b.dataset.ap, approve: true }, 'Camera approved'));
          el.querySelectorAll('[data-rj]').forEach(b => b.onclick = () => act('review_report', { rid: b.dataset.rj, approve: false }, 'Report dismissed'));
          el.querySelectorAll('[data-keep]').forEach(b => b.onclick = async () => { await keepCam(b.dataset.keep); redraw(); });
          el.querySelectorAll('[data-rmc]').forEach(b => b.onclick = async () => { const r = flagRows().find(x => x.id === b.dataset.rmc); if (r && await removeCam(r.id, r.lat, r.lng)) redraw(); });
        };
        bind();
      },
      onClose: () => { mv && mv.destroy && mv.destroy(); mv = null; }
    });
  }

  /* ---------- press, hold and slide menu ---------- */
  let hold = null;
  function startHold(e) {
    if (hold || !map || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest && e.target.closest('button,a,input,.plrk,.m3r,.m3lm,.m3pin,[data-keep-pop],.lvtop,#top5,.pladm')) return;
    const h = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, sel: null, el: null };
    h.t = setTimeout(() => openMenu(h), HOLD_MS);
    hold = h;
  }
  function openMenu(h) {
    if (hold !== h) return;
    if (map.getZoom && map.getZoom() < 11) { hold = null; toast('Zoom in closer to add a report'); return; }
    const r = host.getBoundingClientRect();
    let ll; try { ll = map.unproject([h.x - r.left, h.y - r.top]); } catch (_) { hold = null; return; }
    h.lat = ll.lat; h.lng = ll.lng; h.on = true;
    try { map.dragPan.disable(); map.touchZoomRotate.disable(); } catch (_) {}
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}
    const el = document.createElement('div'); el.className = 'plrm';
    const R = 92, W = innerWidth;
    // fan of 3 above the finger; flip below if too close to the top; keep inside the screen
    const up = h.y > 170, cx = Math.min(Math.max(h.x, R + 36), W - R - 36);
    const angs = up ? [-150, -90, -30] : [150, 90, 30];
    h.pos = HOLD.map((k, i) => { const a = angs[i] * Math.PI / 180; return { k, x: cx + R * Math.cos(a), y: h.y + R * Math.sin(a) }; });
    // the Suggest a place button sits on the other side of the finger from the icons
    h.sug = window.PLA ? { x: Math.min(Math.max(h.x, 110), W - 110), y: h.y + (up ? 84 : -84), w: 200, h: 56 } : null;
    el.innerHTML = `<div class="dot" style="left:${h.x}px;top:${h.y}px"></div>` +
      h.pos.map(p => `<div class="opt" data-k="${p.k}" style="left:${p.x}px;top:${p.y}px"><img src="${KINDS[p.k].icon}" alt=""></div>`).join('') +
      (h.sug ? `<div class="sug" style="left:${h.sug.x}px;top:${h.sug.y}px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11z"/><path d="M12 7.5v5M9.5 10h5"/></svg>Suggest a place</div>` : '') +
      `<div class="tip"></div>`;
    document.body.appendChild(el); h.el = el;
    requestAnimationFrame(() => el.classList.add('on'));
  }
  function moveHold(e) {
    const h = hold; if (!h || e.pointerId !== h.id) return;
    if (!h.on) { if (Math.hypot(e.clientX - h.x, e.clientY - h.y) > MOVE_TOL) cancel(); return; }
    e.preventDefault(); e.stopPropagation();
    let best = null, bd = 48;
    for (const p of h.pos) { const d = Math.hypot(e.clientX - p.x, e.clientY - p.y); if (d < bd) { bd = d; best = p; } }
    const onSug = !best && h.sug && Math.abs(e.clientX - h.sug.x) < h.sug.w / 2 + 14 && Math.abs(e.clientY - h.sug.y) < h.sug.h / 2 + 14;
    if ((onSug ? 'place' : best && best.k) !== h.sel) {
      h.sel = onSug ? 'place' : best && best.k;
      h.el.querySelectorAll('.opt').forEach(o => o.classList.toggle('hov', o.dataset.k === h.sel));
      const sg = h.el.querySelector('.sug'); sg && sg.classList.toggle('hov', onSug);
      if (onSug && navigator.vibrate) try { navigator.vibrate(6); } catch (_) {}
      const tip = h.el.querySelector('.tip');
      if (best) { tip.textContent = KINDS[best.k].label; tip.style.left = best.x + 'px'; tip.style.top = best.y + 'px'; tip.classList.add('on'); if (navigator.vibrate) try { navigator.vibrate(6); } catch (_) {} }
      else tip.classList.remove('on');
    }
  }
  function endHold(e) {
    const h = hold; if (!h || (e && e.pointerId !== h.id)) return;
    if (h.on && e) { e.preventDefault(); e.stopPropagation(); }
    const pick = h.on && h.sel;
    cancel();
    if (pick === 'place') { window.PLA && PLA.suggest(h.lat, h.lng); return; }
    if (pick) add(pick, h.lat, h.lng);
  }
  function cancel() {
    const h = hold; hold = null; if (!h) return;
    clearTimeout(h.t);
    if (h.el) { const el = h.el; el.classList.remove('on'); setTimeout(() => el.remove(), 160); }
    if (h.on) setTimeout(() => { try { map.dragPan.enable(); map.touchZoomRotate.enable(); } catch (_) {} }, 50);
    if (h.on) { const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', eat, true), 400); }
  }
  // capture on window so the map and the tab swipe never see the slide while the menu is open
  window.addEventListener('pointermove', moveHold, { capture: true, passive: false });
  window.addEventListener('pointerup', endHold, { capture: true });
  window.addEventListener('pointercancel', e => { if (hold && hold.on) { endHold(e); } else cancel(); }, { capture: true });
  window.addEventListener('touchmove', e => { if (hold && hold.on) { e.preventDefault(); e.stopPropagation(); } }, { capture: true, passive: false });
  window.addEventListener('touchend', e => { if (hold && hold.on) e.stopPropagation(); }, { capture: true });

  /* ---------- riding past a head-tap or crash: "Still there" / "Not there" ---------- */
  const asked = new Set(JSON.parse(sessionStorage.getItem('pl:asked') || '[]'));
  let passCard = null, watch = null;
  let fix = null;
  function onPos(p) {
    fix = { lat: p.coords.latitude, lng: p.coords.longitude, t: Date.now() };
    if (passCard || !PL.user) return;
    const { latitude: la, longitude: lo } = p.coords;
    for (const r of reports) {
      if (CAM(r.kind) || r.status !== 'live' || r.by_user === PL.user.id || asked.has(r.id)) continue;
      if (hav(la, lo, r.lat, r.lng) > PASS_M) continue;
      asked.add(r.id); sessionStorage.setItem('pl:asked', JSON.stringify([...asked]));
      askPass(r); break;
    }
  }
  function askPass(r) {
    const el = document.createElement('div'); el.className = 'plpass';
    el.innerHTML = `<img src="${KINDS[r.kind].icon}" alt=""><div class="tx"><b>${KINDS[r.kind].label} ahead</b><span>Reported ${ago(r.created_at)}</span></div>
      <button type="button" data-v="1">Still there</button><button type="button" class="no" data-v="0">Not there</button><i class="bar" style="animation-duration:${ASK_SECS}s"></i>`;
    document.body.appendChild(el); passCard = el;
    const done = () => { clearTimeout(t); el.remove(); passCard = null; };
    const t = setTimeout(done, ASK_SECS * 1000);
    /* swipe it away (sideways or down) to dismiss */
    let sx = 0, sy = 0, dx = 0, dy = 0, on = false;
    el.addEventListener('pointerdown', e => { on = true; sx = e.clientX; sy = e.clientY; dx = dy = 0; });
    el.addEventListener('pointermove', e => {
      if (!on) return; dx = e.clientX - sx; dy = Math.max(0, e.clientY - sy);
      if (Math.abs(dx) < 6 && dy < 6) return;
      el.classList.add('drag'); const h = Math.abs(dx) > dy;
      el.style.transform = h ? `translateX(${dx}px)` : `translateY(${dy}px)`;
      el.style.opacity = String(1 - Math.min(.7, (h ? Math.abs(dx) : dy) / 300));
    });
    const up = () => {
      if (!on) return; on = false; el.classList.remove('drag');
      const h = Math.abs(dx) > dy, far = h ? Math.abs(dx) > 70 : dy > 45;
      if (far) {
        el.style.transform = h ? `translateX(${dx > 0 ? 120 : -120}%)` : 'translateY(140%)'; el.style.opacity = '0';
        el.style.pointerEvents = 'none'; clearTimeout(t); passCard = null; setTimeout(() => el.remove(), 230);
      } else { el.style.transform = ''; el.style.opacity = ''; }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('click', e => { if (Math.abs(dx) > 8 || dy > 8) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
      done(); const { error } = await sb().rpc('vote_report', { rid: r.id, still: b.dataset.v === '1' });
      toast(error ? 'Could not send that' : 'Thanks, riders are updated'); load();
    });
  }
  function startWatch(force) {
    if (watch != null || !navigator.geolocation || !(force || (PL.canRide && PL.canRide()))) return;
    try { watch = navigator.geolocation.watchPosition(onPos, () => {}, { enableHighAccuracy: true, maximumAge: 5000 }); } catch (_) {}
  }


  /* ---------- warning button: report at your own location (Live map and ride screen) ---------- */
  const WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3.5L22 20.5H2z"/><path d="M12 10v4.5M12 17.6v.1"/></svg>';
  function here() {
    if (fix && Date.now() - fix.t < 20000) return Promise.resolve(fix);
    return new Promise((ok, no) => {
      if (!navigator.geolocation) return no(new Error('no gps'));
      navigator.geolocation.getCurrentPosition(p => { onPos(p); ok(fix); }, no, { enableHighAccuracy: true, timeout: 9000, maximumAge: 15000 });
    });
  }
  let qm = null;
  function quickClose() { if (!qm) return; const el = qm.el; qm = null; el.classList.remove('on'); setTimeout(() => el.remove(), 160); }
  async function quickPick(k) {
    quickClose();
    if (!sb()) { toast('Reports need a Pitlean account'); return; }
    toast('Getting your location…');
    try { const f = await here(); add(k, f.lat, f.lng); }
    catch (_) { toast('Turn on location to add a report here'); }
  }
  function quickOpen(btn, e) {
    if (qm) { quickClose(); return; }
    startWatch(true);
    const b = btn.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, GAP = 76;
    // a column of the four options above the button (below if there is no room), names beside them
    // Ali 08:44Z Dec 17: the Live map's button has no Red light cam (only the ride screen's does)
    const L = btn.classList.contains('lv') ? HOLD : ORDER;
    const up = cy - GAP * L.length - 40 > 0, side = cx < innerWidth / 2 ? 1 : -1;
    const pos = L.map((k, i) => ({ k, x: cx, y: cy + (up ? -1 : 1) * GAP * (i + 1) }));
    const el = document.createElement('div'); el.className = 'plrm q';
    el.innerHTML = `<div class="src" style="left:${cx}px;top:${cy}px">${WARN}</div>` +
      pos.map(p => `<div class="opt" data-k="${p.k}" style="left:${p.x}px;top:${p.y}px"><img src="${KINDS[p.k].icon}" alt="${KINDS[p.k].label}"></div><div class="lb" style="left:${p.x + side * 44}px;top:${p.y}px;transform:translate(${side > 0 ? 0 : -100}%,-50%);margin:0;font-size:15px">${KINDS[p.k].label}</div>`).join('');
    document.body.appendChild(el);
    qm = { el, pos, id: e && e.pointerId, sel: null, slid: false };
    requestAnimationFrame(() => el.classList.add('on'));
    el.addEventListener('click', ev => { const o = ev.target.closest('.opt'); ev.stopPropagation(); if (o) quickPick(o.dataset.k); else quickClose(); });
  }
  // hold the button and slide onto an option also works
  window.addEventListener('pointermove', e => {
    if (!qm || e.pointerId !== qm.id) return;
    let best = null, bd = 44;
    for (const p of qm.pos) { const d = Math.hypot(e.clientX - p.x, e.clientY - p.y); if (d < bd) { bd = d; best = p; } }
    const k = best && best.k; if (k) qm.slid = true;
    if (k !== qm.sel) { qm.sel = k; qm.el.querySelectorAll('.opt').forEach(o => o.classList.toggle('hov', o.dataset.k === k)); }
  }, { capture: true });
  window.addEventListener('pointerup', e => {
    if (!qm || e.pointerId !== qm.id) return;
    const k = qm.sel, slid = qm.slid; qm.id = null;
    if (slid && k) { e.preventDefault(); quickPick(k); }
  }, { capture: true });
  function warnBtn(cls) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'plwarn' + (cls ? ' ' + cls : '');
    b.setAttribute('aria-label', 'Report Speed-cam, Red light cam, Head-tap or Crash here'); b.setAttribute('data-keep-pop', '');
    b.innerHTML = WARN;
    b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); quickOpen(b, e); });
    b.addEventListener('click', e => e.stopPropagation());
    return b;
  }
  function placeLive() {
    // Live map: yellow REPORT button above the locate button (Ali 03:49Z Dec 16: wanted on the normal Live map too), admin button above it
    if (!host) return;
    const hr = host.getBoundingClientRect(), loc = host.querySelector('#lvLoc'), lr = loc && loc.getBoundingClientRect();
    let w = host.querySelector('.plwarn.lv');
    if (!w) { w = warnBtn('lv'); host.appendChild(w); }
    w.style.top = 'auto';
    let wb = 230, wl = 22;
    if (lr && lr.height) { wb = Math.round(hr.bottom - lr.top + 12); wl = Math.round(lr.left - hr.left + (lr.width - 52) / 2); }
    w.style.bottom = wb + 'px'; w.style.left = wl + 'px';
    const a = host.querySelector('.pladm'); if (!a) return;
    a.style.top = 'auto'; a.style.bottom = (wb + 52 + 12) + 'px'; a.style.left = Math.round(lr && lr.height ? lr.left - hr.left : 22) + 'px';
  }
  // Ride screen only: a rounded square the size of STOP, mirrored on the left, dimming with it.
  // Full-screen ride map and normal ride screen: mirror of STOP, bottom-left (CALIBRATE button removed from the ride screen Dec 17).
  let rideW = null, rideRc = null;
  function placeRide() {
    const rec = document.getElementById('rec'), st = document.getElementById('stop'), rl = document.getElementById('rLive');
    const sw = st ? st.getBoundingClientRect().width : 0;
    /* STOP grows into a wide slide-to-stop track when pressed (Ali 15:46Z): hide REPORT and CENTER then so they never cover it */
    const on = rec && st && rl && rec.getClientRects().length > 0 && getComputedStyle(rec).visibility !== 'hidden' && sw > 0 && sw < 110 && !rec.classList.contains('stopon') && !document.querySelector('.mcal'); /* never over the calibrate screen (Ali 18:46Z Dec 15) */
    if (!on) { if (rideW) rideW.style.display = 'none'; if (rideRc) rideRc.style.display = 'none'; return; }
    if (!rideW) { rideW = warnBtn('ride'); ['touchstart', 'mousedown', 'wheel'].forEach(t => rideW.addEventListener(t, e => e.stopPropagation(), { passive: true })); rideW.innerHTML = '<span class="kn">' + WARN + '<em>Report</em></span>'; document.body.appendChild(rideW); new MutationObserver(() => rideW.classList.toggle('sdim', st.classList.contains('sdim'))).observe(st, { attributes: true, attributeFilter: ['class'] }); new MutationObserver(placeRide).observe(rec, { attributes: true, attributeFilter: ['class'] }); }
    /* Ali 10:40Z Dec 17: REPORT / CENTER live INSIDE the map box (absolute), so they move with the map in the same frame
       when the ride screen is swiped or dismissed, instead of floating behind as separate fixed layers */
    const full = rec.classList.contains('mapv');
    /* Ali 20:38Z Dec 17: normal ride screen = REPORT takes CALIBRATE's old spot, mirror of STOP bottom-left, and fades
       with STOP when you stop touching (same as full screen). Lives in #rec (not the clipped map box) so swipes move it too. */
    const par = full ? rl : rec;
    if (rideW.parentNode !== par) par.appendChild(rideW);
    rideW.classList.toggle('sdim', st.classList.contains('sdim'));
    const sr = st.getBoundingClientRect(), W = Math.min(90, Math.round(sr.width)), H = Math.min(72, Math.round(sr.height));
    const hr = rl.getBoundingClientRect(), ox = hr.left + rl.clientLeft, oy = hr.top + rl.clientTop;
    rideW.style.zIndex = '60';
    rideW.style.display = 'flex'; rideW.style.width = W + 'px'; rideW.style.height = H + 'px';
    if (full) { rideW.style.left = Math.round(innerWidth - sr.right - ox) + 'px'; rideW.style.top = Math.round(sr.top - oy) + 'px'; }
    else { const rr = rec.getBoundingClientRect(); rideW.style.left = Math.round(rr.right - sr.right) + 'px'; rideW.style.top = Math.round(sr.top - rr.top) + 'px'; }
    // Recenter: same look as STOP, just above the yellow button (full-screen ride map); shows while you roam the map
    const re = document.getElementById('rmRe');
    if (!rideRc) {
      rideRc = document.createElement('button'); rideRc.type = 'button'; rideRc.className = 'plrc'; rideRc.setAttribute('aria-label', 'Recenter the map on you');
      rideRc.innerHTML = '<span class="kn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg><em>Center</em></span>';
      rideRc.addEventListener('click', e => { e.stopPropagation(); const r2 = document.getElementById('rmRe'); if (r2) r2.click(); placeRide(); });
      rideRc.addEventListener('pointerdown', e => e.stopPropagation());
    }
    if (rideRc.parentNode !== rl) rl.appendChild(rideRc);
    const showRc = full && re && !re.hidden;
    rideRc.style.display = showRc ? 'flex' : 'none';
    if (showRc) { rideRc.style.width = W + 'px'; rideRc.style.height = H + 'px'; rideRc.style.left = rideW.style.left; rideRc.style.top = Math.round(sr.top - H - 14 - oy) + 'px'; rideRc.style.zIndex = rideW.style.zIndex; rideRc.classList.toggle('sdim', st.classList.contains('sdim')); }
  }
  setInterval(placeRide, 250);
  setInterval(() => { if (host && host.isConnected) placeLive(); }, 1000);

  /* ---------- hook: the app calls this every time the Live map is shown ---------- */
  window.plLive = function (m3, el, lib) {
    if (!m3 || !el) return;
    const ready = () => {
      if (!m3.map) return;
      map = m3.map; ml = lib || window.maplibregl; host = el;
      if (!el._plr) { el._plr = 1; el.addEventListener('pointerdown', startHold, { capture: true }); }
      marks.forEach(m => { try { m.addTo(map); } catch (_) {} });
      draw(); adminBtn(); placeLive(); setTimeout(placeLive, 900); load();
    };
    if (m3.map) ready(); else if (m3.ready && m3.ready.then) m3.ready.then(() => setTimeout(ready, 0)).catch(() => {}); else setTimeout(ready, 1500);
  };

  window.plRide = function (m3, el, lib) {
    if (!m3 || !el) return;
    const ready = () => {
      if (!m3.map) return;
      rmarks.forEach(m => m.remove()); rmarks.clear();
      rmap = m3.map; ml = ml || lib || window.maplibregl; draw(); load();
    };
    if (m3.map) ready(); else if (m3.ready && m3.ready.then) m3.ready.then(() => setTimeout(ready, 0)).catch(() => {}); else setTimeout(ready, 1500);
  };

  window.PLR = Object.assign(window.PLR || {}, { info: (id, m) => info(id, m), adminBtn: () => adminBtn(), admin: () => admin, flagN, flaggedByMe, flagCam, removeCam, signedIn: () => !!(window.PL && PL.user) });

  /* ---------- start once signed in ---------- */
  if (window.PL && PL.ready) PL.ready.then(async () => {
    if (!sb()) return;
    try { const { data } = await sb().rpc('is_admin'); admin = !!data; } catch (_) {}
    load(); startWatch();
    setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
  });
})();

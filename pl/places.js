/* Pitlean suggested places (Ali 16 Dec 2026): garages, hangout / food spots and photo ops (scenic spots for photos and videos).
   Anyone holds the Live map and slides onto "Suggest a place" (pl/reports.js), picks the type, names it and may add a photo.
   It goes to alighoxt (admin) and shows on everyone's map with its own pin only after approval.
   Tapping a place opens a card on the spot: approved photos (sideways), then "Submit a photo", the bold name, the type,
   and "Let's go", which opens the small Google Maps / Waze / Apple Maps menu. Photos sent there also wait for approval.
   Tables: places, place_photos (pl/supabase-places.sql). */
(function () {
  'use strict';
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => { const e = document.getElementById('toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
  const ago = t => { const m = Math.round((Date.now() - Date.parse(t)) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const MEDIA_RX = /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/media\//i;
  const okUrl = u => typeof u === 'string' && MEDIA_RX.test(u);

  /* the four kinds: pin colour + a line glyph drawn inside the pin's dark disc (24x30 pin, disc at 12,11.5 r 6.2) */
  const KINDS = {
    garage: { label: 'Garage', c: '#ff8a1f', g: '<path d="M14.1 8.6a2.4 2.4 0 0 0-3 3L8.4 14.3a.9.9 0 0 0 1.3 1.3l2.7-2.7a2.4 2.4 0 0 0 3-3l-1.3 1.3-1.2-.3-.3-1.2z"/>' },
    hangout: { label: 'Hangout / food', c: '#a66bff', g: '<circle cx="10.2" cy="10" r="1.4"/><circle cx="14" cy="10" r="1.4"/><path d="M7.7 14.6c.4-1.4 1.3-2.1 2.5-2.1s2.1.7 2.5 2.1M11.6 12.9c.6-.4 1.4-.4 2.4-.4 1.2 0 2.1.7 2.4 2.1"/>' },
    photo: { label: 'Photo op', c: '#38b6ff', g: '<path d="M8.3 10.2h1.8l.9-1.3h2l.9 1.3h1.8v4.6H8.3z"/><circle cx="12" cy="12.5" r="1.5"/>' }
  };
  /* Ali 09:43Z Dec 16: Food and Cafe folded into Hangout / food; old rows show as Hangout / food */
  KINDS.food = KINDS.cafe = KINDS.hangout;
  const ORDER = ['garage', 'hangout', 'photo'];
  const pinSVG = (k, w) => { const K = KINDS[k] || KINDS.garage; w = w || 26; return `<svg viewBox="0 0 24 30" width="${w}" height="${Math.round(w * 1.25)}" aria-hidden="true"><path d="M12 29s10-10.4 10-17.5A10 10 0 0 0 2 11.5C2 18.6 12 29 12 29z" fill="${K.c}"/><circle cx="12" cy="11.5" r="6.6" fill="#141416"/><g fill="none" stroke="${K.c}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${K.g}</g></svg>`; };
  const glyph = (k, w) => { const K = KINDS[k]; return `<svg viewBox="6.5 6 11 11" width="${w || 22}" height="${w || 22}" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${K.g}</g></svg>`; };
  const CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';

  const css = `
  .plpl{cursor:pointer}
  .plpl.pend{opacity:.55}
  .plpl svg{filter:drop-shadow(0 2px 4px rgba(0,0,0,.55))}
  .plpc{position:fixed;z-index:62;width:min(300px,calc(100vw - 24px));padding:10px;border-radius:22px;background:rgba(22,22,26,.92);backdrop-filter:blur(18px) saturate(1.6);-webkit-backdrop-filter:blur(18px) saturate(1.6);
    border:1px solid rgba(255,255,255,.12);color:#fff;font:15px/1.3 var(--sans,Inter,-apple-system,system-ui,sans-serif);opacity:0;transform:scale(.9);transition:opacity .18s ease,transform .22s cubic-bezier(.2,.9,.25,1.1)}
  .plpc.on{opacity:1;transform:none}
  .plpc .plph{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;margin:0 0 12px;border-radius:16px}
  .plpc .plph::-webkit-scrollbar{display:none}
  .plpc .plph>*{flex:none;width:84%;aspect-ratio:16/10;border-radius:16px;scroll-snap-align:start;overflow:hidden;background:#26262b}
  .plpc .plph>:only-child{width:100%;aspect-ratio:16/6}
  .plpc .plph img{width:100%;height:100%;object-fit:cover;display:block}
  .plpc .sub{border:1.5px dashed rgba(255,255,255,.22);background:rgba(255,255,255,.03);color:#c9c9cf;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:600 14px/1.2 var(--sans,Inter,-apple-system,system-ui,sans-serif);cursor:pointer;padding:0}
  .plpc .sub svg{width:26px;height:26px}
  .plpc .sub small{font-weight:500;font-size:12px;color:#8e8e96}
  .plpc .ttl{font-weight:800;font-size:19px;line-height:1.2;margin:0 4px;word-break:break-word}
  .plpc .knd{display:flex;align-items:center;gap:6px;margin:4px 4px 12px;color:#a1a1aa;font-size:14px}
  .plpc .knd i{width:10px;height:10px;border-radius:50%;flex:none}
  .plpc .go{width:100%;min-height:48px;border:0;border-radius:999px;background:#f1f1f3;color:#0b0b0d;font:700 16px/1 var(--sans,Inter,-apple-system,system-ui,sans-serif);cursor:pointer}
  .plpc .go:active{background:#dcdce0}
  .plpc .adm{display:block;margin:8px auto 0;border:0;background:none;color:#8e8e96;font:600 12px/1 var(--sans,Inter,-apple-system,system-ui,sans-serif);padding:6px;cursor:pointer}
  .plpc .pnd{margin:0 4px 10px;font-size:12px;color:#f2b705}
  .plsg .kch{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0 22px}
  .plsg .kch button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:96px;padding:10px 6px;text-align:center!important;border-radius:18px;border:1.5px solid transparent;background:#1a1a1e;color:#fff;font:650 15px/1.15 var(--sans,Inter,-apple-system,system-ui,sans-serif);text-align:left;cursor:pointer}
  .plsg .kch button .gi{width:34px;height:34px;border-radius:50%;background:#141416;display:grid;place-items:center;flex:none}
  .plsg .kch button.on{border-color:#fff;background:#232328}
  .plsg .lbl{display:block;font:600 14px/1 var(--sans,Inter,-apple-system,system-ui,sans-serif);color:#a1a1aa;margin:0 2px 10px}
  .plsg input.plin{width:100%;box-sizing:border-box;min-height:52px;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:#1a1a1e;color:#fff;font:16px/1.2 var(--sans,Inter,-apple-system,system-ui,sans-serif);padding:0 16px;margin:0 0 22px;outline:none}
  .plsg input.plin:focus{border-color:rgba(255,255,255,.4)}
  .plsg .phb{display:flex;align-items:center;gap:14px;width:100%;min-height:64px;border-radius:18px;border:1.5px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.02);color:#d4d4d8;font:600 15px/1.2 var(--sans,Inter,-apple-system,system-ui,sans-serif);padding:8px 14px;cursor:pointer;text-align:left;margin:0 0 8px}
  .plsg .phb svg{width:24px;height:24px;flex:none}
  .plsg .phb img{width:56px;height:48px;border-radius:12px;object-fit:cover;flex:none}
  .plsg .phb small{display:block;font-weight:500;font-size:12px;color:#8e8e96;margin-top:2px}
  .plsg .spot{height:150px;border-radius:20px;overflow:hidden;position:relative;margin:4px 0 22px;background:#151518}
  .plsg .snd{width:100%;margin-top:18px}
  .plsg .snd[disabled]{opacity:.45}
  .plad .adi img.th{width:100%;max-height:170px;object-fit:cover;border-radius:14px;display:block;margin:4px 0 10px}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- data ---------- */
  let places = [], photos = {}, admin = false, adminRows = [];
  async function load() {
    const c = sb(); if (!c || !uid()) return;
    try {
      const { data, error } = await c.from('places').select('id,kind,name,lat,lng,status,by_user,created_at').in('status', ['live', 'pending']).limit(2000);
      if (error) throw error;
      places = (data || []).filter(p => p.status === 'live' || p.by_user === uid());
      if (admin) { const r = await c.rpc('admin_places'); if (!r.error) adminRows = r.data || []; window.PLR && PLR.adminBtn && PLR.adminBtn(); }
      draw();
    } catch (_) {}
  }
  async function photosOf(pid) {
    const c = sb(); if (!c) return [];
    const { data } = await c.from('place_photos').select('id,url,status,by_user,created_at').eq('place_id', pid).order('created_at', { ascending: true }).limit(60);
    return (photos[pid] = (data || []).filter(p => okUrl(p.url)));
  }
  async function upload(dataUrl) {
    const c = sb(), me = uid(); if (!c || !me) throw new Error('sign in');
    const blob = await (await fetch(dataUrl)).blob();
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${me}/place-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await c.storage.from('media').upload(path, blob, { cacheControl: '31536000', upsert: false, contentType: blob.type || 'image/jpeg' });
    if (error) throw error;
    return c.storage.from('media').getPublicUrl(path).data.publicUrl;
  }
  function pickPhoto() {
    return new Promise(ok => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return ok(''); try { ok(typeof photo === 'function' ? await photo(f, 1600) : await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); })); } catch (_) { ok(''); } };
      inp.click();
    });
  }

  /* ---------- pins on the Live map (and the ride map) ---------- */
  const maps = []; /* {map, ml, marks: Map} */
  function attach(m3) {
    const ready = () => {
      if (!m3.map) return;
      for (let i = maps.length - 1; i >= 0; i--) if (!maps[i].map.getContainer().isConnected || maps[i].map === m3.map) { maps[i].marks.forEach(m => m.remove()); maps.splice(i, 1); }
      maps.push({ map: m3.map, ml: window.maplibregl, marks: new Map() }); draw();
    };
    if (m3.map) ready(); else if (m3.ready && m3.ready.then) m3.ready.then(() => setTimeout(ready, 0)).catch(() => {}); else setTimeout(ready, 1500);
  }
  function draw() {
    for (const M of maps) {
      if (!M.ml) continue;
      const seen = new Set();
      for (const p of places) {
        seen.add(p.id); let m = M.marks.get(p.id);
        if (m && m._k !== p.kind + p.status + p.name) { m.remove(); m = null; }
        if (!m) {
          const el = document.createElement('div'); el.className = 'm3lm plpl' + (p.status === 'pending' ? ' pend' : '');
          el.innerHTML = `${pinSVG(p.kind)}<span>${esc(p.name)}</span>`;
          el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${p.name}, ${(KINDS[p.kind] || {}).label || ''}`);
          el.addEventListener('click', e => { e.stopPropagation(); open(p.id, [e.clientX, e.clientY]); });
          m = new M.ml.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(M.map); m._k = p.kind + p.status + p.name;
          M.marks.set(p.id, m);
        }
      }
      for (const [id, m] of M.marks) if (!seen.has(id)) { m.remove(); M.marks.delete(id); }
    }
  }
  const wrap = name => { const f = window[name]; window[name] = function (m3, el, lib) { try { f && f.apply(this, arguments); } finally { if (m3) attach(m3); } }; };
  wrap('plLive'); wrap('plRide');

  /* ---------- the card on the spot ---------- */
  let card = null;
  function closeCard() { const c = card; if (!c) return; card = null; document.removeEventListener('pointerdown', c._out, true); c.classList.remove('on'); setTimeout(() => c.remove(), 200); }
  function place(el, at) {
    const vw = innerWidth, vh = innerHeight, w = el.offsetWidth, h = el.offsetHeight, sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0;
    let left = Math.max(12, Math.min(vw - w - 12, at[0] - w / 2)), top = at[1] - h - 34;
    if (top < 12 + sat) top = at[1] + 14;
    top = Math.max(12 + sat, Math.min(vh - h - 12, top));
    el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.transformOrigin = `${Math.max(0, Math.min(w, at[0] - left))}px ${top < at[1] ? '100%' : '0'}`;
  }
  function cardHTML(p, L) {
    const K = KINDS[p.kind] || KINDS.garage, pend = p.status === 'pending';
    const live = L.filter(x => x.status === 'live');
    return `<div class="plph" data-scroll data-noswipe>${live.map(x => `<div><img src="${esc(x.url)}" alt="${esc(p.name)}" loading="lazy"></div>`).join('')}
      ${pend ? '' : `<button type="button" class="sub" data-sub>${CAM}Submit a photo<small>Shows after approval</small></button>`}</div>
      ${pend ? '<p class="pnd">Waiting for approval. Only you can see it.</p>' : ''}
      <div class="ttl">${esc(p.name)}</div><div class="knd"><i style="background:${K.c}"></i>${esc(K.label)}</div>
      <button type="button" class="go" data-go>Let's go</button>
      ${admin && !pend ? '<button type="button" class="adm" data-rm>Remove from map</button>' : ''}`;
  }
  async function open(id, at) {
    const p = places.find(x => x.id === id); if (!p) return;
    window.closeTMenu && closeTMenu(); closeCard();
    const el = document.createElement('div'); el.className = 'plpc'; el.setAttribute('role', 'dialog'); el.setAttribute('data-scroll', ''); el.setAttribute('data-keep-pop', '');
    el.innerHTML = cardHTML(p, photos[id] || []);
    document.body.appendChild(el); card = el; place(el, at);
    requestAnimationFrame(() => el.classList.add('on'));
    el._out = e => { if (!el.contains(e.target)) closeCard(); };
    setTimeout(() => document.addEventListener('pointerdown', el._out, true), 0);
    const strip = () => el.querySelector('.plph');
    ['touchstart', 'touchmove', 'pointerdown'].forEach(t => el.addEventListener(t, e => e.stopPropagation(), { passive: true }));
    const wire = () => {
      el.querySelector('[data-go]').onclick = () => letsGo(p, at);
      const s = el.querySelector('[data-sub]'); s && (s.onclick = () => submitPhoto(p, s));
      const r = el.querySelector('[data-rm]'); r && (r.onclick = async () => { const { error } = await sb().rpc('remove_place', { pid: p.id }); toast(error ? 'Could not do that' : 'Removed from the map'); closeCard(); load(); });
    };
    wire();
    const L = await photosOf(id);
    if (card !== el) return;
    const sx = strip() ? strip().scrollLeft : 0;
    el.innerHTML = cardHTML(p, L); wire(); if (strip()) strip().scrollLeft = sx; place(el, at);
  }
  function letsGo(p, at) {
    closeCard();
    const ll = p.lat.toFixed(5) + ',' + p.lng.toFixed(5);
    if (typeof tapMenu !== 'function') { location.href = 'https://www.google.com/maps/dir/?api=1&destination=' + ll; return; }
    setTimeout(() => tapMenu(at, `<div class="tmh"><b>${esc(p.name)}</b><span>${esc((KINDS[p.kind] || {}).label || '')}</span></div><a href="https://www.google.com/maps/dir/?api=1&destination=${ll}" target="_blank" rel="noopener"><span class="mi g">G</span>Google Maps</a><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener"><span class="mi w">W</span>Waze</a><a href="https://maps.apple.com/?daddr=${ll}" target="_blank" rel="noopener"><span class="mi a"></span>Apple Maps</a>`), 60);
  }
  async function submitPhoto(p, btn) {
    if (!uid()) { toast('Sign in to send photos'); return; }
    const d = await pickPhoto(); if (!d) return;
    const old = btn.innerHTML; btn.innerHTML = 'Sending…'; btn.disabled = true;
    try {
      const url = await upload(d);
      const { error } = await sb().from('place_photos').insert({ place_id: p.id, url });
      if (error) throw error;
      toast(admin ? 'Photo added' : 'Photo sent to alighoxt. It shows once approved.');
      if (admin) { delete photos[p.id]; }
    } catch (e) { toast(/too many/i.test(e && e.message || '') ? 'Too many photos today. Try again tomorrow.' : 'Could not send that photo'); }
    btn.innerHTML = old; btn.disabled = false;
  }

  /* ---------- suggest a place (opened from the hold menu with the spot you held) ---------- */
  function suggest(lat, lng) {
    if (!sb() || !uid()) { toast('Sign in to suggest a place'); return; }
    if (!window.UI) return;
    const X = window.PLX || {};
    let kind = '', ph = '', mv = null, busy = false;
    UI.page(`${UI.backBar('Live Map')}<div class="plsg">
      <h1 class="t2" style="margin:8px 0 8px!important">Suggest a place</h1>
      <p class="mut" style="margin:0 0 18px;color:#a1a1aa">It goes to alighoxt and shows on everyone's map once it's approved.</p>
      <div class="spot mapc" id="pgM"></div>
      <span class="lbl">What is it?</span>
      <div class="kch">${ORDER.map(k => `<button type="button" data-k="${k}"><span class="gi" style="color:${KINDS[k].c}">${glyph(k, 22)}</span>${KINDS[k].label}</button>`).join('')}</div>
      <span class="lbl">Name</span>
      <input class="plin" id="pgN" maxlength="60" placeholder="e.g. Moto Hub Al Quoz" autocomplete="off">
      <span class="lbl">Photo</span>
      <button type="button" class="phb" id="pgP">${CAM}<span>Add a photo<small>Optional</small></span></button>
      <button type="button" class="btn wh snd" id="pgS" disabled>Send</button></div>`, {
      wire: (el, rec) => {
        if (X.MapView) {
          try {
            mv = new X.MapView(el.querySelector('#pgM'));
            const fit = () => { if (!mv) return; mv.set && mv.set({ pins: [{ lat, lng, k: '•', c: '#e8304a', n: 'Here' }] }); mv.cx = X.MX(lng); mv.cy = X.MY(lat); mv.k = 2 ** 15.5; mv.req && mv.req(); };
            mv.o && (mv.o.fit = fit);
            [60, 520].forEach(t => setTimeout(() => { mv && mv.resize && mv.resize(); fit(); }, t));
          } catch (_) { mv = null; }
        }
        const n = el.querySelector('#pgN'), s = el.querySelector('#pgS');
        const upd = () => { s.disabled = !(kind && n.value.trim()) || busy; };
        el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); upd(); });
        n.oninput = upd;
        el.querySelector('#pgP').onclick = async () => {
          const d = await pickPhoto(); if (!d) return; ph = d;
          el.querySelector('#pgP').innerHTML = `<img src="${d}" alt="Photo of the place"><span>Photo added<small>Tap to change</small></span>`;
        };
        s.onclick = async () => {
          const name = n.value.trim(); if (!kind || !name || busy) return;
          busy = true; upd(); s.textContent = 'Sending…';
          try {
            const { data, error } = await sb().from('places').insert({ kind, name, lat, lng }).select('id').single();
            if (error) throw error;
            if (ph) { try { const url = await upload(ph); await sb().from('place_photos').insert({ place_id: data.id, url }); } catch (_) { toast('Place sent, but the photo did not upload'); } }
            UI.close(rec);
            toast(admin ? 'Place added to the map' : 'Sent to alighoxt. It shows on the map once approved.');
            if (window.sfx) try { sfx('save'); } catch (_) {}
            load();
          } catch (e) { busy = false; s.textContent = 'Send'; upd(); toast(/too many/i.test(e && e.message || '') ? 'Too many suggestions today. Try again tomorrow.' : 'Could not send it. Try again.'); }
        };
      },
      onClose: () => { mv && mv.destroy && mv.destroy(); mv = null; }
    });
  }

  /* ---------- admin: a "Suggested places" card on the admin page (pl/reports.js adminList) ---------- */
  function adminCard(host, goTo) {
    if (!host) return;
    const item = r => {
      const K = KINDS[r.pkind] || KINDS.garage, isPh = r.kind === 'photo';
      return `<div class="adi"><div class="adh"><b>${esc(isPh ? 'New photo' : r.name)}</b><span>${esc(K.label)}</span></div>
        ${r.url && okUrl(r.url) ? `<img class="th" src="${esc(r.url)}" alt="" loading="lazy">` : ''}
        <p>${isPh ? `For ${esc(r.name)}` : 'Place suggestion'}${r.username ? ' by @' + esc(r.username) : ''} · ${ago(r.created_at)}</p>
        <button class="urow" type="button" data-pgo="${r.place_id}"><b>Location</b><span>View on map</span><i>${UI.I.chev}</i></button>
        <div class="b2row"><button class="btn" type="button" data-prj="${r.kind}:${r.id}">Dismiss</button><button class="btn wh" type="button" data-pap="${r.kind}:${r.id}">Approve</button></div></div>`;
    };
    const render = () => {
      host.innerHTML = `<div class="ucard adcard plad" style="margin-top:16px"><span class="cap">Admin</span><h2 class="t3" style="margin:6px 0 18px!important">Suggested places</h2>
        <div class="adl">${adminRows.map(item).join('') || '<p class="adem">No places or photos waiting. To take a place off the map, tap it and press Remove from map.</p>'}</div></div>`;
      host.querySelectorAll('[data-pgo]').forEach(b => b.onclick = () => { const r = adminRows.find(x => x.place_id === b.dataset.pgo); r && goTo && goTo(r.lat, r.lng); });
      const act = async (v, ok) => { const [k, id] = v.split(':'); const { error } = k === 'photo' ? await sb().rpc('review_place_photo', { phid: id, approve: ok }) : await sb().rpc('review_place', { pid: id, approve: ok });
        toast(error ? 'Could not do that' : ok ? (k === 'photo' ? 'Photo approved' : 'Place is on the map') : 'Dismissed'); photos = {}; await load(); render(); };
      host.querySelectorAll('[data-pap]').forEach(b => b.onclick = () => act(b.dataset.pap, true));
      host.querySelectorAll('[data-prj]').forEach(b => b.onclick = () => act(b.dataset.prj, false));
    };
    render(); load().then(render);
  }

  window.PLA = { suggest, open, adminCard, load, KINDS, pinSVG, get pending() { return adminRows.length; } };

  if (window.PL && PL.ready) PL.ready.then(async () => {
    if (!sb()) return;
    try { const { data } = await sb().rpc('is_admin'); admin = !!data; } catch (_) {}
    load();
    setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
  });
})();

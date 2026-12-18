/* Pitlean speed limits + cameras from OpenStreetMap (Ali Dec 16: "OpenStreetMap plus rider reports").
   Data: pitlean.com/osm/<region>/ built weekly by .github/workflows/osm-data.yml (c) OpenStreetMap contributors, ODbL.
   - Ride screen: the speed limit of the road you are on (sign next to the speed), red when you go over it.
     Unknown limit = no sign (never a guess).
   - Camera ahead card (speed camera / red light camera) while riding, as a reminder to keep to the limit.
   - Camera icons on the Live map and the ride map.
   Safety rules (Ali): no radar tolerance, no reward for riding near the limit, the over-limit warning shows whether or
   not a camera is near. Camera alerts and icons are off where camera warnings are not allowed. */
(function () {
  'use strict';
  const REGIONS = [{ id: 'gcc', bbox: [34.0, 12.0, 60.5, 32.5] }];
  // camera warnings banned or restricted (rough boxes, erring on the side of "off"): Kuwait, Switzerland, Liechtenstein,
  // Germany, France, Cyprus, North Macedonia
  const NO_CAM = [[46.55, 28.52, 48.43, 30.11], [5.9, 45.8, 10.5, 47.85], [9.47, 47.04, 9.64, 47.28], [5.85, 47.27, 15.05, 55.06],
    [-5.15, 41.33, 9.56, 51.09], [32.25, 34.55, 34.6, 35.72], [20.45, 40.85, 23.04, 42.37]];
  const SNAP_M = 30, AHEAD_M = 500, CONE = 35, OVER_S = 3, FLASH_M = 200;
  const D2R = Math.PI / 180;
  const inBox = (b, lat, lng) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];
  // the world data (osm/w/) already leaves out the countries where camera warnings are not allowed (by country, not by
  // box, so Barcelona or the Netherlands are not caught by a rough box); the boxes are only for the old Gulf data
  const camsOK = (lat, lng) => W.ok === true || !NO_CAM.some(b => inBox(b, lat, lng));
  const hav = (a, b, c, d) => { const R = 6371e3, x = (c - a) * D2R, y = (d - b) * D2R, h = Math.sin(x / 2) ** 2 + Math.cos(a * D2R) * Math.cos(c * D2R) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const brg = (a, b, c, d) => { const y = Math.sin((d - b) * D2R) * Math.cos(c * D2R), x = Math.cos(a * D2R) * Math.sin(c * D2R) - Math.sin(a * D2R) * Math.cos(c * D2R) * Math.cos((d - b) * D2R); return (Math.atan2(y, x) / D2R + 360) % 360; };
  const adiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

  const css = `
  #rec .spd{position:relative}
  .plsl{position:absolute;right:4px;top:2px;width:64px;height:64px;border-radius:50%;background:#fff;border:7px solid #e3141c;box-sizing:border-box;
    display:flex;align-items:center;justify-content:center;color:#111;font:800 26px/1 var(--cond,Barlow),-apple-system,system-ui,sans-serif;letter-spacing:-.02em;
    box-shadow:0 4px 14px rgba(0,0,0,.45);transition:transform .2s,background .2s,color .2s;pointer-events:none}
  .plsl[hidden]{display:none}
  .plsl.n3{font-size:21px}
  .plsl.over{background:#e3141c;color:#fff;border-color:#fff;animation:plslP 1s ease-in-out infinite}
  @keyframes plslP{50%{transform:scale(1.1)}}
  @media (prefers-reduced-motion:reduce){.plsl.over{animation:none}}
  /* Ali 09:57Z Dec 17: more than 20 km/h over the limit = the mini map border pulses and flashes quickly for 1 s */
  #rLive.plfar::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:6;
    border:4px solid #ff1f2d;box-shadow:inset 0 0 22px rgba(255,31,45,.75),0 0 18px rgba(255,31,45,.8);animation:plFar .25s ease-in-out 4}
  @keyframes plFar{0%,100%{opacity:0;border-width:2px}45%{opacity:1;border-width:6px}}
  /* Ali 18:26Z Dec 17: approaching a speed camera = the whole mini map briefly flashes green (under the limit) or red (over it) */
  #rLive .plcf{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:5;opacity:0}
  #rLive .plcf.g{background:rgba(34,230,110,.42);box-shadow:inset 0 0 0 4px #22e66e,inset 0 0 40px rgba(34,230,110,.9);animation:plCf .9s ease-out 1}
  #rLive .plcf.r{background:rgba(255,31,45,.45);box-shadow:inset 0 0 0 4px #ff1f2d,inset 0 0 40px rgba(255,31,45,.9);animation:plCf .9s ease-out 1}
  @keyframes plCf{0%{opacity:0}12%{opacity:1}35%{opacity:.35}55%{opacity:1}100%{opacity:0}}
  /* Ali 20:02Z Dec 17: 1-20 km/h over = one light red flash; more than 20 over = keeps flashing red until you slow down or pass the camera */
  #rLive .plcf.l{background:rgba(255,60,70,.2);box-shadow:inset 0 0 0 3px rgba(255,60,70,.85),inset 0 0 28px rgba(255,40,55,.55);animation:plCf .9s ease-out 1}
  #rLive .plcf.rr{background:rgba(255,31,45,.5);box-shadow:inset 0 0 0 5px #ff1f2d,inset 0 0 46px rgba(255,31,45,.95);animation:plCfRR .6s ease-in-out infinite}
  @keyframes plCfRR{0%,100%{opacity:.08}50%{opacity:1}}
  @media (prefers-reduced-motion:reduce){#rLive .plcf.g,#rLive .plcf.r,#rLive .plcf.l{animation:plCfR .9s linear 1}@keyframes plCfR{0%,70%{opacity:.8}100%{opacity:0}}#rLive .plcf.rr{animation:none;opacity:.7}}
  /* Ali 18:27Z Dec 17: during a ride the cameras on the mini map pulse red with a very bright horizontal red shine.
     20:02Z redesign: one flat screen-level beam (no blend modes or scaling), styles x/y/z for Ali's pick */
  .plcfx{width:0;height:0;pointer-events:none}
  .plcfx>*{position:absolute;left:0;top:0;pointer-events:none}
  .plcfx .d{width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#ff2d3d;box-shadow:0 0 0 2px rgba(255,255,255,.9),0 0 12px 3px rgba(255,30,45,.9)}
  .plcfx .s{width:170px;height:2px;margin:-1px 0 0 -85px;border-radius:2px;
    background:linear-gradient(90deg,rgba(255,40,55,0),rgba(255,40,55,.9) 28%,#fff 50%,rgba(255,40,55,.9) 72%,rgba(255,40,55,0))}
  .plcfx .h{width:150px;height:10px;margin:-5px 0 0 -75px;border-radius:5px;
    background:linear-gradient(90deg,rgba(255,30,45,0),rgba(255,30,45,.55) 30%,rgba(255,30,45,.8) 50%,rgba(255,30,45,.55) 70%,rgba(255,30,45,0));filter:blur(3px)}
  .plcfx .k{display:none}
  /* x: flat beam, beam and dot breathe together (opacity only) */
  .plcfx.x .d{animation:pcxD 1.2s ease-in-out infinite}
  .plcfx.x .s,.plcfx.x .h{animation:pcxO 1.2s ease-in-out infinite}
  @keyframes pcxD{0%,100%{transform:scale(.9)}50%{transform:scale(1.3)}}
  @keyframes pcxO{0%,100%{opacity:.35}50%{opacity:1}}
  /* y: light bar, a short glowing red bar like a police light bar with a long thin flare through it */
  .plcfx.y .d{display:none}
  .plcfx.y .k{display:block;width:30px;height:8px;margin:-4px 0 0 -15px;border-radius:4px;background:#ff2d3d;box-shadow:0 0 0 1.5px rgba(255,255,255,.9),0 0 14px 4px rgba(255,30,45,.95);animation:pcxO 1s ease-in-out infinite}
  .plcfx.y .s{width:200px;margin-left:-100px;animation:pcxO 1s ease-in-out infinite}
  .plcfx.y .h{animation:pcxO 1s ease-in-out infinite}
  /* z: scanner, a bright spot slides left and right along a faint red line */
  .plcfx.z .s{opacity:.45}
  .plcfx.z .h{opacity:.35}
  .plcfx.z .k{display:block;width:34px;height:4px;margin:-2px 0 0 -17px;border-radius:3px;background:linear-gradient(90deg,rgba(255,60,70,0),#fff 50%,rgba(255,60,70,0));box-shadow:0 0 10px 3px rgba(255,30,45,.95);animation:pcxZ 1.4s ease-in-out infinite alternate}
  .plcfx.z .d{animation:pcxD 1.4s ease-in-out infinite}
  @keyframes pcxZ{0%{transform:translateX(-62px)}100%{transform:translateX(62px)}}
  @media (prefers-reduced-motion:reduce){.plcfx>*{animation:none!important}}
  .plca{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 58px);transform:translate(-50%,-14px);opacity:0;z-index:70;display:flex;align-items:center;gap:10px;
    padding:8px 14px 8px 8px;border-radius:30px;background:rgba(14,14,16,.94);border:1px solid rgba(255,255,255,.14);color:#f4f4f5;
    font:700 15px/1.15 Barlow,-apple-system,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.55);transition:opacity .25s,transform .25s;pointer-events:none;white-space:nowrap}
  .plca.on{opacity:1;transform:translate(-50%,0)}
  .plca img{width:40px;height:40px;border-radius:50%}
  .plca span{display:block;color:#a1a1aa;font-size:13px;font-weight:600}
  .plca i{font-style:normal;margin-left:4px;width:34px;height:34px;border-radius:50%;background:#fff;border:4px solid #e3141c;box-sizing:border-box;color:#111;
    display:flex;align-items:center;justify-content:center;font:800 14px/1 var(--cond,Barlow),sans-serif}
  .plca i:empty{display:none}
  .plcpw .maplibregl-popup-content{background:rgba(14,14,16,.96);border:1px solid rgba(255,255,255,.14);border-radius:22px;padding:8px 10px 8px 8px;box-shadow:0 8px 24px rgba(0,0,0,.55)}
  .plcpw .maplibregl-popup-tip{display:none}
  .plosc{display:flex;align-items:center;gap:10px;color:#f4f4f5;font:600 13px/1.2 Inter,-apple-system,system-ui,sans-serif;white-space:nowrap}
  .plosc img{width:34px;height:34px;border-radius:50%}
  .plosc b{display:block;font-size:14px;font-weight:700}
  .plosc span{display:block;color:#a1a1aa;margin-top:2px}
  .plosc i{font-style:normal;width:40px;height:40px;border-radius:50%;background:#fff;border:5px solid #e3141c;box-sizing:border-box;color:#111;
    display:flex;align-items:center;justify-content:center;font:800 17px/1 var(--cond,Barlow),sans-serif;flex:none}
  .plosc i.n3{font-size:14px}
  .plosc{flex-wrap:wrap}.plcpb{flex-basis:100%;display:flex;align-items:center;justify-content:flex-end;gap:8px}.plcpb:empty{display:none}
  .plcpb span{flex:1;color:#f2b705;font-size:12px;white-space:normal}
  .plcpb button{border:0;border-radius:999px;padding:7px 12px;font:700 12px/1 Inter,-apple-system,system-ui,sans-serif;cursor:pointer;color:#fff;background:#2c2c32;outline:0}
  .plcpb button.adm{background:#f2b705;color:#111}.plcpb button:disabled{opacity:.55}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- data ---------- */
  const regs = new Map();   // id -> {idx, cams, tiles: Map(name -> ways|Promise)}
  const get = u => fetch(u, { cache: 'default' }).then(r => r.ok ? r.json() : Promise.reject(r.status));
  // Worldwide (Ali 12:54Z Dec 17): osm/w/cams.json = every camera in the world (dots on the whole globe), speed limits in
  // z11 tiles per Geofabrik region (osm/w/r/<region>/lim/), found through osm/w/tx/<z6 x>_<z6 y>.json. Built by
  // .github/workflows/osm-world.yml. Until it is published (or if it fails) the Gulf data (osm/gcc/) is used as before.
  const W = { ok: null, tx: new Map() }, WZ = 11;
  function world() {
    if (W.ok !== null || W.busy) return; W.busy = 1;
    const r = { id: 'w', idx: { z: WZ }, cams: [], tiles: new Map(), names: null, world: true };
    get('osm/w/cams.json').then(c => { W.ok = true; r.cams = c.c || []; regs.set('w', r); drawCams(); })
      .catch(() => { W.ok = false; for (const m of maps) try { m.fire('moveend'); } catch (_) {} });
  }
  world();
  function regionAt(lat, lng) { return W.ok === true ? { id: 'w' } : W.ok === false ? REGIONS.find(r => inBox(r.bbox, lat, lng)) : null; }
  function region(id) {
    let r = regs.get(id);
    if (!r && id === 'w') return { id: 'w', idx: null, cams: [], tiles: new Map() };
    if (!r) {
      r = { id, idx: null, cams: [], tiles: new Map(), names: null };
      regs.set(id, r);
      get(`osm/${id}/index.json`).then(i => { r.idx = i; r.names = new Set(i.tiles); }).catch(() => {});
      get(`osm/${id}/cams.json`).then(c => { r.cams = c.c || []; drawCams(); }).catch(() => {});
    }
    return r;
  }
  function tileXY(lat, lng, z) {
    const n = 2 ** z, la = Math.max(-85.05, Math.min(85.05, lat)) * D2R;
    return [Math.floor((lng + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)];
  }
  // a tile = list of ways {s: limit, ow, pts: Float64Array [lng,lat,...], bb: [w,s,e,n]}
  function decode(j) {
    return (j.w || []).map(a => {
      const n = (a.length - 2) / 2, p = new Float64Array(n * 2);
      let x = a[2], y = a[3]; p[0] = x / 1e5; p[1] = y / 1e5;
      for (let i = 1; i < n; i++) { x += a[2 + i * 2]; y += a[3 + i * 2]; p[i * 2] = x / 1e5; p[i * 2 + 1] = y / 1e5; }
      let w = 180, s = 90, e = -180, nn = -90;
      for (let i = 0; i < p.length; i += 2) { w = Math.min(w, p[i]); e = Math.max(e, p[i]); s = Math.min(s, p[i + 1]); nn = Math.max(nn, p[i + 1]); }
      return { s: a[0], ow: !!(a[1] & 1), mj: !!(a[1] & 2), pts: p, bb: [w, s, e, nn] };
    });
  }
  // world: which regions hold this z11 tile (a tile on a border can be in two), then their ways together
  function wtile(r, lat, lng) {
    const [x, y] = tileXY(lat, lng, WZ), name = `${WZ}_${x}_${y}`, sq = `${x >> (WZ - 6)}_${y >> (WZ - 6)}`;
    let tx = W.tx.get(sq);
    if (tx === undefined) {
      W.tx.set(sq, null);
      get(`osm/w/tx/${sq}.json`).then(j => W.tx.set(sq, j)).catch(e => { if (e === 404) W.tx.set(sq, {}); else W.tx.delete(sq); });
      return null;
    }
    if (tx === null) return null;
    const ids = tx[name]; if (!ids || !ids.length) return [];
    let t = r.tiles.get(name);
    if (t === undefined) {
      r.tiles.set(name, null);
      Promise.all(ids.map(id => get(`osm/w/r/${id}/lim/${name}.json`).then(decode))).then(parts => {
        r.tiles.set(name, [].concat(...parts));
        if (r.tiles.size > 9) { const k = r.tiles.keys().next().value; if (k !== name) r.tiles.delete(k); }
      }).catch(() => r.tiles.delete(name));
      return null;
    }
    return t;
  }
  function tile(r, lat, lng) {
    if (r.world) return wtile(r, lat, lng);
    if (!r.idx) return null;
    const [x, y] = tileXY(lat, lng, r.idx.z), name = `${r.idx.z}_${x}_${y}`;
    if (!r.names.has(name)) return [];
    let t = r.tiles.get(name);
    if (t === undefined) {
      r.tiles.set(name, null);
      get(`osm/${r.id}/lim/${name}.json`).then(j => {
        r.tiles.set(name, decode(j));
        if (r.tiles.size > 9) { const k = r.tiles.keys().next().value; if (k !== name) r.tiles.delete(k); }
      }).catch(() => r.tiles.delete(name));
      return null;
    }
    return t;
  }

  /* ---------- snapping: which road am I on ---------- */
  let cur = null, cand = null, candN = 0;
  function snap(ways, lat, lng, hd, mps) {
    const kx = 111320 * Math.cos(lat * D2R), ky = 110540, pad = SNAP_M / ky;
    let best = null;
    for (const w of ways) {
      const b = w.bb;
      if (lng < b[0] - pad * 1.2 || lng > b[2] + pad * 1.2 || lat < b[1] - pad || lat > b[3] + pad) continue;
      const p = w.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = (p[i] - lng) * kx, ay = (p[i + 1] - lat) * ky, bx = (p[i + 2] - lng) * kx, by = (p[i + 3] - lat) * ky;
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2));
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d > SNAP_M) continue;
        let pen = 0;
        if (hd != null && mps > 3) {
          const sb = (Math.atan2(dx, dy) / D2R + 360) % 360, df = adiff(sb, hd);
          const ok = w.ow ? df : Math.min(df, 180 - df);
          if (ok > 45) continue;
          pen = ok / 3;
        }
        const sc = d + pen;
        if (!best || sc < best.sc) best = { w, sc, d };
      }
    }
    return best;
  }
  function onRoad(ways, lat, lng, hd, mps) {
    const b = snap(ways, lat, lng, hd, mps);
    if (!b) { cand = null; candN = 0; if (cur && ++cur.miss > 2) cur = null; return cur && cur.w; }
    if (cur && cur.w === b.w) { cur.miss = 0; return cur.w; }
    // change road only when two fixes in a row agree (no flicker at junctions)
    if (cand === b.w) candN++; else { cand = b.w; candN = 1; }
    if (!cur || candN >= 2) { cur = { w: b.w, miss: 0 }; cand = null; candN = 0; }
    return cur.w;
  }

  /* ---------- ride screen ---------- */
  let farOn = false, farT = 0;
  function farFlash() {
    const m = document.getElementById('rLive'); if (!m) return;
    m.classList.remove('plfar'); void m.offsetWidth; m.classList.add('plfar');
    clearTimeout(farT); farT = setTimeout(() => m.classList.remove('plfar'), 1050);
  }
  let sign = null, card = null, overT = 0, alerted = new Set(), shown = null, lastFix = 0;
  function signEl() {
    if (sign && sign.isConnected) return sign;
    const spd = document.querySelector('#rec .spd');
    if (!spd || document.getElementById('laps')) return null;   // track mode: no road limits
    sign = document.createElement('div'); sign.className = 'plsl'; sign.hidden = true; sign.setAttribute('role', 'img');
    spd.appendChild(sign); return sign;
  }
  function showLimit(lim, kmh) {
    const el = signEl(); if (!el) return;
    if (!lim) { el.hidden = true; el.classList.remove('over'); overT = 0; farOn = false; return; }
    // flash once each time the speed goes more than 20 over; re-arms after dropping back to 17 over or less
    if (kmh > lim + 20) { if (!farOn) { farOn = true; farFlash(); } } else if (kmh <= lim + 17) farOn = false;
    if (el.textContent !== String(lim)) { el.textContent = lim; el.classList.toggle('n3', lim >= 100); el.setAttribute('aria-label', 'Speed limit ' + lim + ' km/h'); }
    el.hidden = false;
    if (kmh > lim + 1) { if (!overT) overT = Date.now(); } else overT = 0;
    const over = overT && Date.now() - overT >= OVER_S * 1000;
    if (over && !el.classList.contains('over') && navigator.vibrate) try { navigator.vibrate([80, 60, 80]); } catch (_) {}
    el.classList.toggle('over', !!over);
  }
  function camCard(c, d) {
    if (!card || !card.isConnected) { card = document.createElement('div'); card.className = 'plca'; card.setAttribute('role', 'status'); document.body.appendChild(card); }
    if (!c) { card.classList.remove('on'); shown = null; return; }
    const red = c[2] === 1 || c[2] === 3;
    card.innerHTML = `<img src="pl/ic/${red ? 'red' : 'cam'}.webp" alt=""><div>${c[2] === 3 ? 'Speed and red light camera ahead' : red ? 'Red light camera ahead' : c[2] === 2 ? 'Average speed check ahead' : 'Speed camera ahead'}<span>${Math.max(50, Math.round(d / 50) * 50)} m</span></div><i>${c[3] || ''}</i>`;
    card.classList.add('on'); shown = c;
  }
  // flash the whole mini map once per camera: green = at/under the limit, red = over it.
  // If it flashed green and the rider then goes over before passing the camera, it flashes red once more.
  let cfT = 0, cfOn = false; const camFl = new Map();
  function cfEl() {
    const m = document.getElementById('rLive'); if (!m) return null;
    let f = m.querySelector(':scope > .plcf');
    if (!f) { f = document.createElement('div'); f.className = 'plcf'; f.setAttribute('aria-hidden', 'true'); m.appendChild(f); }
    return f;
  }
  // one flash: 'g' green (at/under the limit), 'l' light red (1-20 over)
  function camFlash(kind) {
    const f = cfEl(); if (!f || cfOn) return;
    f.className = 'plcf'; void f.offsetWidth; f.className = 'plcf ' + kind;
    clearTimeout(cfT); cfT = setTimeout(() => { if (!cfOn) f.className = 'plcf'; }, 950);
  }
  // nonstop red flashing (more than 20 over at a camera)
  function camAlarm(on) {
    if (on === cfOn) return; cfOn = on;
    const f = cfEl(); if (!f) return;
    clearTimeout(cfT); f.className = on ? 'plcf rr' : 'plcf';
    if (on && navigator.vibrate) try { navigator.vibrate([90, 70, 90]); } catch (_) {}
  }
  // per camera: green once, light red once (also after a green), nonstop red while more than 20 over
  function camFlashCheck(c, kmh, roadLim) {
    const lim = c[3] || roadLim; if (!lim) { camAlarm(false); return; }   // no known limit: nothing to compare
    const k = c[0] + ',' + c[1], was = camFl.get(k), v = Math.round(kmh);
    if (v > lim + 20 || (cfOn && v > lim + 18)) { camFl.set(k, 'rr'); camAlarm(true); return; }
    camAlarm(false);
    if (v > lim) { if (was === undefined || was === 'g') { camFl.set(k, 'l'); camFlash('l'); } }
    else if (was === undefined) { camFl.set(k, 'g'); camFlash('g'); }
  }
  function camsAhead(r, lat, lng, hd, mps, roadLim) {
    if (!camsOK(lat, lng) || hd == null || mps < 3) { camAlarm(false); if (shown) camCard(null); return; }
    let best = null;
    for (const c of r.cams) {
      if (hidden.has(camKey(c))) continue;
      if (Math.abs(c[0] - lat) > 0.006 || Math.abs(c[1] - lng) > 0.007) continue;
      const d = hav(lat, lng, c[0], c[1]);
      if (d > AHEAD_M) continue;
      if (adiff(brg(lat, lng, c[0], c[1]), hd) > CONE && d > 25) continue;
      if (!best || d < best.d) best = { c, d };
    }
    // Ali 18:43Z Dec 17: no "camera ahead" pill any more (it covered the speed); the mini map flash 200 m before the camera is the warning
    if (best && best.d <= FLASH_M) { const k = best.c[0] + ',' + best.c[1]; if (!alerted.has(k)) { alerted.add(k); if (navigator.vibrate) try { navigator.vibrate(40); } catch (_) {} } camFlashCheck(best.c, mps * 3.6, roadLim); } else camAlarm(false);
    if (shown) camCard(null);
  }
  // called from onFix() in index.html on every accepted ride GPS fix
  let prevFix = null;
  window.plFix = function (lat, lng, mps, hd, acc, demo) {
    lastFix = Date.now();
    const rg = regionAt(lat, lng); if (!rg) { showLimit(0, 0); camCard(null); return; }
    const r = region(rg.id);
    let h = hd != null && isFinite(hd) && hd >= 0 ? hd : null;
    // no compass heading from the GPS (demo ride, or iOS gives -1 at times): use the direction from the last fixes
    if (h == null && prevFix && hav(prevFix[0], prevFix[1], lat, lng) > 4) h = brg(prevFix[0], prevFix[1], lat, lng);
    else if (h == null && prevFix) h = prevFix[2];
    if (!prevFix || hav(prevFix[0], prevFix[1], lat, lng) > 4) prevFix = [lat, lng, h];
    const ways = tile(r, lat, lng);
    const w = ways ? onRoad(ways, lat, lng, h, mps || 0) : null;
    showLimit(w ? w.s : 0, (mps || 0) * 3.6);
    camsAhead(r, lat, lng, h, mps || 0, w ? w.s : 0);
  };
  // ride ended (no fixes for a while, or the ride screen is gone): clear everything
  setInterval(() => {
    if (!lastFix) return;
    if (Date.now() - lastFix > 15000 || !document.querySelector('#rec .spd')) { lastFix = 0; cur = null; prevFix = null; farOn = false; alerted.clear(); camFl.clear(); camAlarm(false); camCard(null); if (sign) sign.hidden = true; }
  }, 5000);

  /* ---------- camera icons on the maps ---------- */
  const maps = new Set(); let LIB = null;
  // cameras the admin removed (Supabase cam_hidden, Ali 08:44Z Dec 17)
  const camKey = c => 'o:' + c[0].toFixed(5) + ',' + c[1].toFixed(5);
  const hidden = new Set();
  let rcams = [];   // live rider-reported cameras, set by reports.js (PLOSM.setRep)
  function loadHidden() {
    const c = window.PL && PL.client; if (!c) return;
    c.from('cam_hidden').select('cam').limit(5000).then(({ data }) => { if (!data) return; hidden.clear(); data.forEach(x => hidden.add(x.cam)); drawCams(); }).catch(() => {});
  }
  if (window.PL && PL.ready && PL.ready.then) PL.ready.then(loadHidden); else setTimeout(loadHidden, 3000);
  function camsGeo() {
    const f = [];
    for (const r of regs.values()) for (const c of r.cams) {
      if (!camsOK(c[0], c[1])) continue;
      const key = camKey(c); if (hidden.has(key)) continue;
      f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [c[1], c[0]] }, properties: { key, la: c[0], lo: c[1], t: c[2], l: c[3] || 0, k: c[2] === 1 || c[2] === 3 ? 'plred' : 'plcam', c: c[2] === 1 || c[2] === 3 ? '#ff6a00' : '#ff2d3d' } });
    }
    // Ali 12:54Z Dec 17: approved rider-reported cameras are drawn by these same layers, so they look and behave
    // exactly like the map-data ones (same glow dot, shrink, street-level icon); tapping one opens the report card.
    for (const r of rcams) {
      if (!camsOK(r.lat, r.lng)) continue;
      const red = r.kind === 'red';
      f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [r.lng, r.lat] }, properties: { key: 'r:' + r.id, rid: r.id, la: r.lat, lo: r.lng, t: red ? 1 : 0, l: 0, k: red ? 'plred' : 'plcam', c: red ? '#ff6a00' : '#ff2d3d' } });
    }
    return { type: 'FeatureCollection', features: f };
  }
  // fade factor k (0..1) scales every camera opacity. Ali 11:38Z Dec 16: on launch the dots fade in with the
  // Live intro zoom instead of popping in; kept at 0 while the intro hides the map (#lvMap.lvintro).
  const Zx = ['zoom'];
  function setK(m, k) {
    m._plk = k;
    try {
      // Ali 11:53Z Dec 17: same as the petrol dots, on the globe (below z8.4) the dots shrink, never hidden; "Medium" brightness (11:58Z): lighter red, nearly full opacity
      if (m.getLayer('plosmcamg')) m.setPaintProperty('plosmcamg', 'circle-opacity', ['interpolate', ['linear'], Zx, 3, .2 * k, 6, .3 * k, 8.41, .4 * k, 11.5, .55 * k, 15.35, .55 * k, 15.65, 0]);
      const d = ['interpolate', ['linear'], Zx, 3, .9 * k, 6, k, 15.35, k, 15.65, 0];
      if (m.getLayer('plosmcamd')) { m.setPaintProperty('plosmcamd', 'circle-opacity', d); m.setPaintProperty('plosmcamd', 'circle-stroke-opacity', d); }
      if (m.getLayer('plosmcam')) m.setPaintProperty('plosmcam', 'icon-opacity', ['interpolate', ['linear'], Zx, 15.35, 0, 15.65, k]);
    } catch (_) {}
  }
  function fadeIn(m, ms) {
    if (m._plfade || (m._plk || 0) >= 1) return;
    const k0 = m._plk || 0, t0 = performance.now();
    m._plfade = 1;
    const step = now => {
      if (m._plhold) { m._plfade = 0; return; }
      const x = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - x, 3);
      setK(m, k0 + (1 - k0) * e);
      if (x < 1) requestAnimationFrame(step); else m._plfade = 0;
    };
    requestAnimationFrame(step);
  }
  const hasCams = () => { for (const r of regs.values()) if (r.cams.length) return true; return false; };
  // Ali 12:37Z Dec 17: the camera dots show during the Live intro zoom too, like the petrol dots (no hold while #lvMap.lvintro);
  // they just fade in once the camera data has loaded.
  function watchIntro(m) { m._plhold = false; m._plk = 0; }

  // Settings > Map > Speed cameras (Ali 11:43Z Dec 17): shows/hides the camera dots and icons on the maps only;
  // ride alerts (camera ahead, speed limit sign) are unchanged. On by default, off = localStorage pl:cams 'off'
  const camsOn = () => { try { return localStorage.getItem('pl:cams') !== 'off'; } catch (_) { return true; } };
  function camVis(m) { const v = camsOn() ? 'visible' : 'none'; for (const id of ['plosmcamg', 'plosmcamd', 'plosmcam']) try { m.getLayer(id) && m.setLayoutProperty(id, 'visibility', v); } catch (_) {} }
  function camsSet(v) { try { v ? localStorage.removeItem('pl:cams') : localStorage.setItem('pl:cams', 'off'); } catch (_) {} for (const m of maps) try { camVis(m); } catch (_) {} }
  async function addTo(m) {
    if (!m || maps.has(m)) return; maps.add(m); watchIntro(m);
    const go = async () => {
      try {
        for (const [id, src] of [['plcam', 'pl/ic/cam.webp'], ['plred', 'pl/ic/red.webp']]) {
          if (!m.hasImage(id)) { const im = await m.loadImage(src); if (!m.hasImage(id)) m.addImage(id, im.data); }
        }
        if (!m.getSource('plosmcam')) m.addSource('plosmcam', { type: 'geojson', data: camsGeo(), attribution: '© OpenStreetMap contributors' });
        // Same look as rider-reported cameras (Ali 09:22Z Dec 16): below z11.5 a small glowing dot that keeps
        // shrinking as you zoom out (12px * --rz, see index.html cz()); only at street level (z15.5, Ali 09:23Z)
        // it turns into a small camera icon. Never cut off. Tap = road speed limit card.
        const Z = ['zoom'], RZ = (g, a, b) => ['interpolate', ['exponential', 1.464], Z, 3, g, 8.41, a, 11.5, b * .55, 13.8, b * .7, 15.3, b];   // Ali 05:49Z Dec 18: smaller at city zoom so dots aren't mistaken for riders   // g = globe size (z3)
        const dotOp = ['interpolate', ['linear'], Z, 15.35, 1, 15.65, 0], icOp = ['interpolate', ['linear'], Z, 15.35, 0, 15.65, 1];
        if (!m.getLayer('plosmcamg')) m.addLayer({ id: 'plosmcamg', type: 'circle', source: 'plosmcam', maxzoom: 15.7,
          paint: { 'circle-color': ['get', 'c'], 'circle-radius': RZ(.6, 2.8, 9.1), 'circle-blur': 1, 'circle-opacity': ['interpolate', ['linear'], Z, 15.35, .55, 15.65, 0], 'circle-pitch-scale': 'viewport' } });
        if (!m.getLayer('plosmcamd')) m.addLayer({ id: 'plosmcamd', type: 'circle', source: 'plosmcam', maxzoom: 15.7,
          paint: { 'circle-color': ['interpolate', ['linear'], Z, 5, ['case', ['==', ['get', 'c'], '#ff6a00'], '#ff8a3d', '#ff4b58'], 8.41, ['get', 'c']], 'circle-radius': RZ(.35, .8, 2.6), 'circle-stroke-color': 'rgba(255,255,255,.85)', 'circle-stroke-width': RZ(0, .4, 1.3),
            'circle-opacity': dotOp, 'circle-stroke-opacity': dotOp, 'circle-pitch-scale': 'viewport' } });
        if (!m.getLayer('plosmcam')) m.addLayer({ id: 'plosmcam', type: 'symbol', source: 'plosmcam', minzoom: 15.3,
          layout: { 'icon-image': ['get', 'k'], 'icon-size': ['interpolate', ['linear'], Z, 15.5, 0.08, 16.5, 0.094, 18.5, 0.115], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport' },
          paint: { 'icon-opacity': icOp } });
        setK(m, m._plk || 0); camVis(m);
        if (!m._plhold && hasCams()) fadeIn(m, 900);
      } catch (_) {}
    };
    m.on('click', e => {
      try {
        // Ali 20:05Z Dec 17: a camera is tappable only when zoomed in far enough to show its camera picture, not as a dot
        if (m.getZoom() < 15.35) return;
        const p = e.point, L = ['plosmcam'].filter(id => m.getLayer(id));
        const f = L.length && m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: L })[0];
        if (f && f.properties.rid && window.PLR && PLR.info) PLR.info(f.properties.rid, m); else if (f) camPop(m, f);
      } catch (_) {}
    });
    // the style can be swapped (2D/3D, day/night): put the layer back each time
    m.on('styledata', () => { if (!m.getSource('plosmcam')) go(); });
    if (m.isStyleLoaded()) go(); else m.once('load', go);
  }
  // tap a camera: what it is + the speed limit of the road it watches (camera tag, else the nearest mapped road)
  let pop = null;
  function limitAt(lat, lng, cb, n = 0) {
    const rg = regionAt(lat, lng), r = rg && regs.get(rg.id), ways = r && tile(r, lat, lng);
    if (ways === null && n < 40) return setTimeout(() => limitAt(lat, lng, cb, n + 1), 250);   // a road tile can take a few seconds on mobile data
    const b = ways && ways.length ? snap(ways, lat, lng, null, 0) : null;
    cb(b ? b.w.s : 0);
  }
  function camPop(m, f) {
    const lib = window.maplibregl || LIB; if (!lib || !lib.Popup) return;
    const [lng, lat] = f.geometry.coordinates, t = +f.properties.t, red = t === 1 || t === 3;
    const name = t === 3 ? 'Speed and red light camera' : red ? 'Red light camera' : t === 2 ? 'Average speed check' : 'Speed camera';
    const el = document.createElement('div'); el.className = 'plosc';
    const paint = lim => { el.innerHTML = `<img src="pl/ic/${red ? 'red' : 'cam'}.webp" alt=""><div><b>${name}</b><span>${lim ? 'Speed limit ' + lim + ' km/h' : 'Speed limit not mapped'}</span></div>${lim ? `<i class="${lim >= 100 ? 'n3' : ''}">${lim}</i>` : ''}`; };
    const key = f.properties.key, R = window.PLR;
    const bar = document.createElement('div'); bar.className = 'plcpb';
    const fillBar = () => {
      if (!R || !key) { bar.innerHTML = ''; return; }
      const n = R.flagN(key);
      if (R.admin()) bar.innerHTML = `${n ? `<span>${n} ${n === 1 ? 'rider says' : 'riders say'} it's not there</span>` : ''}<button class="adm" data-rmc>Remove camera</button>`;
      else if (R.signedIn()) bar.innerHTML = R.flaggedByMe(key) ? '<button disabled>Reported</button>' : '<button data-nt>Not there</button>';
      else bar.innerHTML = '';
      const b1 = bar.querySelector('[data-rmc]'), b2 = bar.querySelector('[data-nt]');
      if (b1) b1.onclick = async e => { e.stopPropagation(); if (await R.removeCam(key, +f.properties.la, +f.properties.lo)) pop && pop.remove(); };
      if (b2) b2.onclick = async e => { e.stopPropagation(); if (await R.flagCam(key, +f.properties.la, +f.properties.lo)) pop && pop.remove(); };
    };
    const paint0 = paint; const paintAll = l => { paint0(l); el.appendChild(bar); fillBar(); };
    paintAll(+f.properties.l); if (!+f.properties.l) { el.querySelector('span').textContent = 'Checking speed limit…'; limitAt(lat, lng, l => paintAll(l)); }
    try { pop && pop.remove(); } catch (_) {}
    pop = new lib.Popup({ closeButton: false, closeOnClick: true, closeOnMove: true, offset: 16, className: 'plcpw', maxWidth: '260px' }).setLngLat([lng, lat]).setDOMContent(el).addTo(m);
  }
  function drawCams() {
    const g = camsGeo();
    for (const m of maps) { try { const s = m.getSource('plosmcam'); s && s.setData(g); if (s && !m._plhold && g.features.length) fadeIn(m, 900); } catch (_) { maps.delete(m); } }
  }
  /* ---------- pulsing cameras with a horizontal red shine, ride mini map only (Ali 18:27Z Dec 17) ---------- */
  // HTML markers (screen-aligned, so the shine stays horizontal however the map turns) for the cameras near the view.
  const cfxStyle = () => 'y';   // Ali 20:37Z Dec 17 picked B: light bar (x flat beam / z scanner kept in CSS, unused)
  function rideFx(m) {
    const lib = window.maplibregl || LIB; if (!lib || !lib.Marker || m._plfx) return;
    const mk = new Map(); m._plfx = mk;
    let iv = 0;
    const near = (b, pad) => {
      const out = [], S = b.getSouth() - pad, N = b.getNorth() + pad, Wd = b.getWest() - pad, E = b.getEast() + pad;
      const add = (lat, lng, k) => { if (lat >= S && lat <= N && lng >= Wd && lng <= E && camsOK(lat, lng) && !hidden.has(k)) out.push([lat, lng, k]); };
      for (const r of regs.values()) for (const c of r.cams) if (c[0] >= S && c[0] <= N && c[1] >= Wd && c[1] <= E) add(c[0], c[1], camKey(c));
      for (const r of rcams) add(r.lat, r.lng, 'r:' + r.id);
      return out;
    };
    const sync = () => {
      try {
        if (!document.body.contains(m.getContainer())) { clearInterval(iv); for (const e of mk.values()) e.m.remove(); mk.clear(); m._plfx = null; return; }
        const keep = new Set();
        if (camsOn()) for (const [lat, lng, k] of near(m.getBounds(), .004)) {
          if (keep.size >= 40) break;
          keep.add(k);
          let e = mk.get(k);
          if (!e) {
            const el = document.createElement('div'); el.className = 'plcfx ' + cfxStyle(); el.innerHTML = '<i class="h"></i><i class="s"></i><i class="k"></i><i class="d"></i>';
            e = { el, m: new lib.Marker({ element: el, anchor: 'center', rotationAlignment: 'viewport', pitchAlignment: 'viewport', subpixelPositioning: true }).setLngLat([lng, lat]).addTo(m) };
            mk.set(k, e);
          }
        }
        for (const [k, e] of mk) if (!keep.has(k)) { e.m.remove(); mk.delete(k); }
      } catch (_) {}
    };
    m.on('moveend', sync); sync(); iv = setInterval(sync, 3000);
    m._plfxSync = sync;
  }
  function hook(name) {
    const prev = window[name];
    window[name] = function (m3, el, lib) {
      if (lib) LIB = lib;
      try { prev && prev.apply(this, arguments); } catch (_) {}
      if (!m3) return;
      const ready = () => {
        try {
          const m = m3.map; if (!m || !m.addLayer) return;
          // load the region around the map's centre (and wherever it is moved) so cameras show before any ride fix
          const look = () => { try { const c = m.getCenter(), rg = regionAt(c.lat, c.lng); if (rg && m.getZoom() >= 4) { const r = region(rg.id); if (m.getZoom() >= 13.5) tile(r, c.lat, c.lng); } } catch (_) {} };   // close up: fetch the road tile early so a tapped camera shows its limit at once
          if (!m._plosm) { m._plosm = 1; m.on('moveend', look); }
          look(); addTo(m); if (name === 'plRide') rideFx(m);
        } catch (_) {}
      };
      if (m3.map) ready(); else if (m3.ready && m3.ready.then) m3.ready.then(() => setTimeout(ready, 0)).catch(() => {}); else setTimeout(ready, 1500);
    };
  }
  hook('plLive'); hook('plRide');
  window.PLOSM = { camsOn, camsSet, regionAt, camsOK, hide: k => { hidden.add(k); drawCams(); }, setRep: l => { rcams = l || []; drawCams(); }, limitAt: (lat, lng, cb) => { const rg = regionAt(lat, lng); if (!rg) return cb(0); region(rg.id); limitAt(lat, lng, cb); },
    // the mapped roads (with one-way direction) around a point, for the ride map's lane snapping in index.html (Map3D.snap).
    // null while the road tile is still loading or there is no road data here.
    ways: (lat, lng) => { try { const rg = regionAt(lat, lng); if (!rg) return null; const w = tile(region(rg.id), lat, lng); return w && w.length ? w : null; } catch (_) { return null; } } };
})();

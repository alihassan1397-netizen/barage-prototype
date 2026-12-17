/* Pitlean website hero: a staged "drone shot" scene (Ali 10:13Z Dec 16).
   1. Low drone camera glides down Sheikh Zayed Road by Downtown, slightly faster than a crew of riders,
      with a slow float; speed cameras sit by the road and the crew gets a "Speed camera ahead" alert.
   2. The camera pulls out over the city: friend groups riding together in clusters in different areas.
   3. One rider in a group stops: crash detected, the crew is alerted.
   Since Ali 13:36Z: all of it runs at once as one continuous world, and only the camera moves (see world()).
   It's a showcase drawn on the hero map, not live data. PLCinema.world(map, ml) -> { stop() } */
(function () {
  'use strict';
  const ROOT = /^\/site\//.test(location.pathname) ? '/' : '/';
  /* Sheikh Zayed Road centreline, Al Quoz end to Trade Centre (from the bundled OSM major-roads data) */
  const SZR = [[55.24664,25.17711],[55.24787,25.1783],[55.24902,25.17947],[55.24997,25.1807],[55.25104,25.18182],[55.25204,25.18287],[55.25299,25.18403],[55.25413,25.1852],[55.25517,25.18632],[55.25622,25.18745],[55.25743,25.18868],[55.25844,25.18982],[55.25946,25.19091],[55.26054,25.19212],[55.2616,25.19312],[55.26262,25.1944],[55.26371,25.19557],[55.26482,25.19668],[55.26585,25.19785],[55.26685,25.19908],[55.26782,25.20039],[55.26869,25.20164],[55.2695,25.20297],[55.27031,25.20436],[55.27123,25.20558],[55.27207,25.20679],[55.27287,25.208],[55.27377,25.20924],[55.2746,25.21051],[55.27558,25.21187],[55.27639,25.21312],[55.27742,25.21444],[55.27836,25.21573],[55.27903,25.21693],[55.27999,25.21821],[55.28102,25.21949],[55.28198,25.22055],[55.28272,25.222],[55.2833,25.22286]];
  const LAT0 = 25.2, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110540;
  /* the road as metres, with distance along it */
  const P = SZR.map(([x, y]) => [(x - SZR[0][0]) * KX, (y - SZR[0][1]) * KY]);
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const LEN = S[S.length - 1];
  /* point s metres along the road, shifted `side` metres to the right of travel; plus heading (deg, 0 = north) */
  function at(s, side) {
    s = Math.max(0, Math.min(LEN - 0.01, s)); let i = 1; while (S[i] < s) i++;
    const a = P[i - 1], b = P[i], f = (s - S[i - 1]) / (S[i] - S[i - 1]);
    /* smooth the heading over ~60 m so the camera doesn't snap at each vertex */
    const h = head(s);
    const r = h * Math.PI / 180, x = a[0] + (b[0] - a[0]) * f + Math.cos(r) * side, y = a[1] + (b[1] - a[1]) * f - Math.sin(r) * side;
    return { lng: SZR[0][0] + x / KX, lat: SZR[0][1] + y / KY, h };
  }
  function rawHead(s) { s = Math.max(0, Math.min(LEN - 0.01, s)); let i = 1; while (S[i] < s) i++; const a = P[i - 1], b = P[i]; return Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; }
  function head(s) { let sx = 0, sy = 0; for (let k = -3; k <= 3; k++) { const r = rawHead(s + k * 20) * Math.PI / 180; sx += Math.sin(r); sy += Math.cos(r); } return Math.atan2(sx, sy) * 180 / Math.PI; }

  /* friend groups ride real roads (Ali 11:05Z: no cursors floating through blocks); paths traced from the bundled OSM roads */
  const GP = {"jum":[[55.24189,25.20372],[55.24237,25.20437],[55.2445,25.2072],[55.24552,25.20857],[55.24558,25.20864],[55.24574,25.20887],[55.24581,25.20897],[55.24661,25.21003],[55.24667,25.2101],[55.24783,25.21166],[55.24802,25.21192],[55.24819,25.21214],[55.24897,25.21318],[55.24912,25.21338],[55.24991,25.21443],[55.24996,25.2145],[55.25079,25.21559],[55.25097,25.21581],[55.25193,25.21705],[55.25208,25.21724],[55.25303,25.21846],[55.2532,25.21869],[55.25327,25.21878],[55.25407,25.21981],[55.25414,25.21991],[55.25428,25.2201],[55.25468,25.22062],[55.2555,25.22169],[55.25566,25.22191],[55.25659,25.22311]],"quoz":[[55.23248,25.15755],[55.23047,25.15881],[55.23015,25.15927],[55.23016,25.15987],[55.2312,25.16114],[55.23363,25.16388],[55.23456,25.16467],[55.236,25.16601],[55.23697,25.16706],[55.23901,25.16926],[55.24075,25.1711],[55.24129,25.17152],[55.24606,25.17669]],"khail":[[55.30623,25.16959],[55.30743,25.17016],[55.3087,25.17055],[55.31052,25.17077],[55.31625,25.17061],[55.31981,25.17034],[55.32194,25.17007],[55.32581,25.16976],[55.32958,25.16961],[55.34436,25.16913]],"bb":[[55.27762,25.18429],[55.27284,25.17992],[55.2705,25.17739],[55.26986,25.17698],[55.26818,25.17635],[55.26766,25.17592],[55.26733,25.17539],[55.267,25.17392],[55.2667,25.17329],[55.26613,25.17235],[55.26609,25.17196],[55.26622,25.17158],[55.26678,25.17114],[55.2684,25.17075],[55.26943,25.17004],[55.26973,25.16953],[55.26986,25.16896],[55.26975,25.16738],[55.26989,25.16673]],"meydan":[[55.29658,25.1559],[55.29642,25.15609],[55.29605,25.15612],[55.29568,25.15605],[55.29525,25.15597],[55.29519,25.15596],[55.29462,25.15586],[55.29368,25.15579],[55.29174,25.15608],[55.29113,25.15603],[55.28743,25.15401],[55.28548,25.15239],[55.28476,25.15156],[55.28407,25.15074],[55.28384,25.1505],[55.2834,25.15041],[55.28284,25.15088],[55.28218,25.15139],[55.28097,25.15268],[55.27987,25.15407],[55.27809,25.15703],[55.27682,25.15872]]};
  function mkPath(C) {
    const Q = C.map(([x, y]) => [(x - C[0][0]) * KX, (y - C[0][1]) * KY]), D = [0];
    for (let i = 1; i < Q.length; i++) D.push(D[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const N = D[D.length - 1];
    const seg = s => { s = Math.max(0, Math.min(N - 0.01, s)); let i = 1; while (D[i] < s) i++; return [i, s]; };
    const hAt = s => { let sx = 0, sy = 0; for (let k = -2; k <= 2; k++) { const [i] = seg(s + k * 25), a = Q[i - 1], b = Q[i], r = Math.atan2(b[0] - a[0], b[1] - a[1]); sx += Math.sin(r); sy += Math.cos(r); } return Math.atan2(sx, sy); };
    return { len: N, at(s, side) { const [i, ss] = seg(s), a = Q[i - 1], b = Q[i], f = (ss - D[i - 1]) / (D[i] - D[i - 1]), r = hAt(ss);
      const x = a[0] + (b[0] - a[0]) * f + Math.cos(r) * side, y = a[1] + (b[1] - a[1]) * f - Math.sin(r) * side;
      return { lng: C[0][0] + x / KX, lat: C[0][1] + y / KY, h: r * 180 / Math.PI }; } };
  }

  const css = `
  .cin-r{width:34px;height:34px;position:absolute;top:0;left:0;pointer-events:none} /* must stay absolute: relative put every marker in the flow, so each sat lower than the last (the drifting cursors) */
  .cin-r svg{width:34px;height:34px;filter:drop-shadow(0 0 6px rgba(232,48,74,.85)) drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .cin-r.fr svg{filter:drop-shadow(0 0 5px rgba(255,255,255,.55)) drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .cin-r.sm,.cin-r.sm svg{width:18px;height:18px}
  .cin-r.sm svg{transform:scale(calc(.5 + var(--cinz,1)))}
  .cin-tag{position:absolute;left:50%;bottom:38px;transform:translateX(-50%);white-space:nowrap;font:600 11px/1 Inter,system-ui,sans-serif;color:#fff;
    background:rgba(18,18,20,.82);border:1px solid rgba(255,255,255,.14);padding:5px 8px;border-radius:999px;letter-spacing:.01em}
  /* MapLibre writes an inline opacity on every marker root, so all fades below act on a child element */
  .cin-r svg{opacity:0;transition:opacity .6s ease}
  .cin-r.on svg{opacity:var(--f,1)}
  .cin-r.big svg{transform:scale(var(--cinz,1));transition:opacity .6s ease,transform .3s}
  .cin-fade{opacity:0!important}
  .cin-nt{display:flex;align-items:center;gap:5px;pointer-events:none}
  .cin-nt b,.cin-nt>i{opacity:0;transition:opacity .6s ease}
  .cin-nt.on b,.cin-nt.on>i{opacity:var(--f,1)}
  .cin-far .cin-nt b,.cin-far .cin-nt>i,.cin-far .cin-alert{opacity:0!important}
  .cin-nt.r{margin-left:16px}.cin-nt.l{margin-right:16px;flex-direction:row-reverse}
  .cin-nt b{font:700 12px/1 "Barlow Condensed",Inter,system-ui,sans-serif;letter-spacing:.02em;color:#3dff7a;text-shadow:0 0 8px rgba(61,255,122,.75);
    background:rgba(6,20,10,.78);border:1px solid rgba(61,255,122,.75);box-shadow:0 0 10px rgba(61,255,122,.35);padding:4px 7px;border-radius:7px}
  .cin-nt i{font:600 11px/1 Inter,system-ui,sans-serif;font-style:normal;color:#fff;background:rgba(14,14,16,.82);border:1px solid rgba(255,255,255,.14);padding:4px 6px;border-radius:6px}
  .cin-nt .cin-alert{left:0;bottom:30px;transform:none}.cin-nt .cin-alert.on{transform:translateY(-4px)}
  .cin-cam{width:30px;height:30px;border-radius:50%;background:rgba(14,14,16,.9) url(${ROOT}pl/ic/cam.webp) center/20px no-repeat;border:1.5px solid #f5c518;
    box-shadow:0 0 0 0 rgba(245,197,24,.6);animation:cinPing 1.6s ease-out infinite;pointer-events:none}
  @keyframes cinPing{0%{box-shadow:0 0 0 0 rgba(245,197,24,.55)}100%{box-shadow:0 0 0 22px rgba(245,197,24,0)}}
  .cin-alert{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;white-space:nowrap;
    font:600 12px/1 Inter,system-ui,sans-serif;color:#111;background:#f5c518;padding:7px 11px 7px 8px;border-radius:999px;box-shadow:0 6px 18px rgba(0,0,0,.45);
    opacity:0;transition:opacity .35s, transform .35s;pointer-events:none}
  .cin-alert.on{opacity:1;transform:translateX(-50%) translateY(-4px)}
  .cin-alert img{width:16px;height:16px}
  .cin-g{pointer-events:none}
  .cin-gi{font:700 12px/1 Inter,system-ui,sans-serif;color:#fff;background:rgba(18,18,20,.86);border:1px solid rgba(255,255,255,.16);border-radius:999px;
    padding:6px 10px 6px 6px;display:flex;align-items:center;gap:6px;white-space:nowrap;transform:translateY(-26px);opacity:0;transition:opacity .5s}
  .cin-far .cin-g.on .cin-gi{opacity:var(--f,1)} /* group pills only in the wide views, so they never crowd the close shots */
  .cin-g i{width:8px;height:8px;border-radius:50%;background:#2ecc71;box-shadow:0 0 8px #2ecc71}
  .cin-g span{color:rgba(255,255,255,.6);font-weight:600}
  .cin-crash{width:18px;height:18px;border-radius:50%;background:#e8304a;box-shadow:0 0 0 0 rgba(232,48,74,.7);animation:cinCrash 1s ease-out infinite;pointer-events:none}
  .cin-crw{pointer-events:none}.cin-crw .cin-crash{opacity:0;transition:opacity .6s}.cin-crw.on .cin-crash{opacity:1}
  .cin-cw.inv .cin-card{border-color:rgba(61,255,122,.6)}.cin-dot{width:12px;height:12px;border-radius:50%;background:#3dff7a;box-shadow:0 0 10px #3dff7a;margin:0 4px}
  @keyframes cinCrash{0%{box-shadow:0 0 0 0 rgba(232,48,74,.75)}100%{box-shadow:0 0 0 46px rgba(232,48,74,0)}}
  .cin-cw{pointer-events:none}
  .cin-card{display:flex;align-items:center;gap:10px;background:rgba(18,18,20,.94);border:1px solid rgba(232,48,74,.6);border-radius:16px;padding:10px 14px 10px 10px;
    color:#fff;font:600 13px/1.25 Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.55);transform:translateY(-40px) scale(.92);opacity:0;transition:opacity .4s, transform .4s cubic-bezier(.2,1.4,.4,1);pointer-events:none;white-space:nowrap}
  .cin-cw.on .cin-card{opacity:1;transform:translateY(-48px) scale(1)}
  .cin-card img{width:30px;height:30px}
  .cin-card small{display:block;color:rgba(255,255,255,.6);font-weight:500;font-size:11.5px;margin-top:2px}`;
  let styled = false;
  function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.append(s); }
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 2.5 19.5 20 12 16.2 4.5 20z" fill="#fff" stroke="#e8304a" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const ARROW_W = '<svg viewBox="0 0 24 24"><path d="M12 2.5 19.5 20 12 16.2 4.5 20z" fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>';

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, u) => a + (b - a) * u, angD = (a, b) => ((b - a + 540) % 360) - 180;
  const mod = (a, n) => ((a % n) + n) % n;

  /* One continuous world (Ali 13:36Z Dec 16): every rider is on the map all the time and keeps riding;
     only the camera moves, gliding from spot to spot with no cuts. The whole thing repeats every C seconds,
     and each group "resets" only while the camera is far away from it (with a quick fade), so no jump is ever seen.
     Timeline (seconds in the cycle):
       0-14   helicopter follow cam on the Downtown crew down Sheikh Zayed Road (speed camera alert, a crew passing the other way)
       14-19  glide to Jumeirah
       19-31  Jumeirah cruisers: one rider goes down, crash detected, the riders behind stop to help
       31-36  pull up and out
       36-46  overview of the city: friend groups riding everywhere
       46-51  glide to Al Khail Road
       51-62  side tracking shot of the Al Khail riders: a ride invite goes out
       62-67  glide back to the Downtown crew, and round again */
  const C = 67, TR = 5;
  const SPEED = 1.45; /* Ali 16:00Z: the whole loop plays faster (about 46 s) */
  function world(map, ml) {
    style();
    let dead = false, raf = 0; const marks = [];
    const mk = (el, ll, o) => { const m = new ml.Marker(Object.assign({ element: el }, o || {})).setLngLat(ll).addTo(map); marks.push(m); return m; };
    const box = map.getContainer(), W = () => box.clientWidth || 1280, H = () => box.clientHeight || 720;
    const NE = 13, V = 27.5;                       /* north-east carriageway; ~99 km/h, inside the 100 limit */
    const SZRP = { len: LEN, at: (x, side) => at(x, side) };
    const arrow = (cls, lead) => { const el = document.createElement('div'); el.className = 'cin-r ' + cls + (lead ? '' : ' fr'); el.innerHTML = lead ? ARROW : ARROW_W; return el; };
    /* fade for a reset: 0 right at the reset moment, 1 after 0.7 s either side */
    const resetFade = (tc, r) => { const d = Math.abs(angD(0, (tc - r) / C * 360)) / 360 * C; return smooth(d / .7); };

    /* ---- the Downtown crew (big cursors, green name tags with speed) ---- */
    const crew = [{ n: 'ali', lane: 1, gap: 0, side: 1 }, { n: 'sara', lane: 0, gap: -26, side: -1 }, { n: 'omar', lane: 2, gap: -44, side: 1 }, { n: 'zay', lane: 1, gap: -70, side: -1 }];
    const CREW_RESET = 52, crewS = tc => 1000 - V * mod(0 - CREW_RESET, C) + V * mod(tc - CREW_RESET, C);
    crew.forEach((c, i) => {
      c.m = mk(arrow('big', !i), [SZR[0][0], SZR[0][1]], { rotationAlignment: 'map', pitchAlignment: 'viewport' });
      const tg = document.createElement('div'); tg.className = 'cin-nt ' + (c.side > 0 ? 'r' : 'l'); tg.innerHTML = `<b>${c.n}</b><i>97 km/h</i>`;
      if (!i) { const a = document.createElement('div'); a.className = 'cin-alert'; a.innerHTML = `<img src="${ROOT}pl/ic/cam.webp" alt=""><span>Speed camera in 300 m</span>`; tg.append(a); c.alert = a; }
      c.sp = tg.querySelector('i'); c.t = mk(tg, [SZR[0][0], SZR[0][1]], { anchor: c.side > 0 ? 'left' : 'right' });
    });
    const camsAt = [1350, 1900];
    camsAt.forEach(s => { const p = at(s, NE + 16); const el = document.createElement('div'); el.className = 'cin-cam'; mk(el, [p.lng, p.lat]); });

    /* ---- friend groups (small cursors + a group pill) ---- */
    const G = [
      /* passes the crew the other way, mid drone shot */
      { n: 'Downtown night ride', k: 5, p: SZRP, side: -NE, dir: -1, v: 25, reset: 52, sAt: [7, 1192] },
      { n: 'Jumeirah cruisers', k: 5, p: mkPath(GP.jum), v: 22, reset: 4, sAt: [21, 1250], crash: true },
      { n: 'Al Quoz crew', k: 3, p: mkPath(GP.quoz), v: 24, reset: 8, sAt: [40, 1300] },
      { n: 'Al Khail riders', k: 6, p: mkPath(GP.khail), v: 25, reset: 12, sAt: [56, 1900] },
      { n: 'Business Bay', k: 3, p: mkPath(GP.bb), v: 20, reset: 26, sAt: [40, 1200] },
      { n: 'Meydan loop', k: 4, p: mkPath(GP.meydan), v: 22, reset: 8, sAt: [40, 1300] }];
    G.forEach(g => {
      /* s(tc): position of the pack leader; it rides on and is moved back once per cycle at g.reset */
      g.dir = g.dir || 1; const base = g.sAt[1] - g.dir * g.v * mod(g.sAt[0] - g.reset, C); g.sOf = tc => base + g.dir * g.v * mod(tc - g.reset, C);
      g.lab = document.createElement('div'); g.lab.className = 'cin-g'; g.lab.innerHTML = `<div class="cin-gi"><i></i>${g.n} <span>· ${g.k}</span></div>`;
      g.lm = mk(g.lab, [55.27, 25.19], { anchor: 'bottom' });
      g.r = []; for (let j = 0; j < g.k; j++) g.r.push({ j, m: mk(arrow('sm', !j), [55.27, 25.19], { rotationAlignment: 'map', pitchAlignment: 'viewport' }) });
    });
    const jum = G[1], khail = G[3];
    /* crash: Jumeirah rider 3 goes down at 22 s, the two behind ease to a stop beside them */
    const CRASH_T = 22.5, ring = document.createElement('div'); ring.className = 'cin-crw'; ring.innerHTML = '<i class="cin-crash" style="display:block"></i>'; const ringM = mk(ring, [55.27, 25.19]);
    const card = document.createElement('div'); card.className = 'cin-cw'; card.innerHTML = `<div class="cin-card"><img src="${ROOT}pl/ic/crash.webp" alt=""><div>Crash detected · @maya<small>Jumeirah cruisers alerted, location shared</small></div></div>`;
    const cardM = mk(card, [55.27, 25.19], { anchor: 'bottom' });
    const inv = document.createElement('div'); inv.className = 'cin-cw inv'; inv.innerHTML = `<div class="cin-card"><i class="cin-dot"></i><div>Ride invite · Meydan loop, 9 PM<small>@zay invited the Al Khail riders</small></div></div>`;
    const invM = mk(inv, [55.27, 25.19], { anchor: 'bottom' });

    let lastTc = -1, fno = 0;
    const far = ll => { const m = mpx(ll), span = 4 * Math.pow(2, -cam.z); return Math.abs(m[0] - cam.x) > span || Math.abs(m[1] - cam.y) > span; };
    function place(tc, tAbs) {
      fno++;
      /* the crew */
      const sp = crewS(tc), cf = resetFade(tc, CREW_RESET);
      crew.forEach((c, i) => {
        const p = at(sp + c.gap + Math.sin(tAbs * .45 + i * 1.7) * 2.5, NE - 3.6 + c.lane * 3.6);
        c.m.setLngLat([p.lng, p.lat]); c.m.setRotation(p.h); c.t.setLngLat([p.lng, p.lat]);
        c.m.getElement().style.setProperty('--f', cf); c.t.getElement().style.setProperty('--f', cf);
        if (Math.floor(tAbs * 2) !== c.lu) { c.lu = Math.floor(tAbs * 2); c.sp.textContent = Math.round(97 + Math.sin(tAbs * .7 + i * 2) * 2.2) + ' km/h'; }
      });
      const next = camsAt.find(x => x > sp), d = next ? next - sp : 1e9;
      crew[0].alert.classList.toggle('on', d < 320 && d > 40 && tc < 16);
      if (d < 320) { const txt = 'Speed camera in ' + Math.max(50, Math.round(d / 50) * 50) + ' m'; if (crew[0].alert.lastChild.textContent !== txt) crew[0].alert.lastChild.textContent = txt; }
      /* the groups */
      G.forEach(g => {
        /* groups far outside the view only move every 6th frame (cheap PCs) */
        if (g.r[0].ll && far(g.r[0].ll) && (fno + g.r.length) % 6) return;
        const s = g.sOf(tc), f = resetFade(tc, g.reset);
        let lead = null;
        g.r.forEach(r => {
          let a = s - g.dir * r.j * 55 + Math.sin(tAbs * .6 + r.j) * 4;
          if (g.crash && (tc > CRASH_T || tc < g.reset)) {
            const sc = g.sOf(CRASH_T) - 2 * 55;                     /* where rider 3 went down */
            if (r.j === 2) { const x = a - sc; a = sc + 18 * (1 - Math.exp(-Math.max(0, x) / 18)); }
            if (r.j > 2) { const tgt = sc - 16 * (r.j - 2), x = a - (tgt - 45); if (x > 0) a = tgt - 45 * Math.exp(-x / 45); }
          }
          const sideOff = (g.side || 0) + (r.j % 2 ? 4 : -4);
          const q = g.p.at(a, sideOff), h = g.dir === -1 ? q.h + 180 : q.h;
          r.m.setLngLat([q.lng, q.lat]); r.m.setRotation(h); r.m.getElement().style.setProperty('--f', f); r.ll = [q.lng, q.lat];
          if (!r.j) lead = q;
        });
        g.lm.setLngLat([lead.lng, lead.lat]); g.lab.style.setProperty('--f', f);
      });
      /* crash ring + card */
      const cr = jum.r[2].ll; ringM.setLngLat(cr); cardM.setLngLat(cr);
      const crashOn = tc > CRASH_T + .2 && tc < 50;
      ring.classList.toggle('on', crashOn); card.classList.toggle('on', crashOn && tc > CRASH_T + .8);
      /* ride invite rides with the Al Khail leader */
      invM.setLngLat(khail.r[0].ll); inv.classList.toggle('on', tc > 53.5 && tc < 61.5);
      lastTc = tc;
    }

    /* ---- camera: shots joined by smooth flights; nothing is ever cut ---- */
    const mid = rs => { let x = 0, y = 0; rs.forEach(r => { x += r.ll[0]; y += r.ll[1]; }); return [x / rs.length, y / rs.length]; };
    const SHOTS = [
      { t: 0, d: 14, f: (tc) => { const u = smooth(tc / 14), p = at(crewS(tc) - 30, NE); return { c: [p.lng, p.lat], z: 16.3 + .35 * u, p: 62 + 6 * u, b: p.h - 18 + 34 * u }; } },
      { t: 19, d: 12, f: (tc) => { const u = smooth((tc - 19) / 12), q = jum.r[2].ll; return { c: q, z: 15.1 + .5 * u, p: 58 + 4 * u, b: 20 - 40 * u }; } },
      { t: 36, d: 10, f: (tc) => { const u = (tc - 36) / 10; return { c: [55.276, 25.178], z: 13.1, p: 54, b: 8 + 14 * u }; } },
      { t: 51, d: 11, f: (tc) => { const u = smooth((tc - 51) / 11), q = mid(khail.r.slice(0, 3)), h = khail.p.at(khail.sOf(tc), 0).h; return { c: q, z: 15.6 + .3 * u, p: 66, b: h - 70 + 20 * u }; } }];
    const mpx = (c) => { const x = (c[0] + 180) / 360, s = Math.sin(c[1] * Math.PI / 180), y = .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); return [x, y]; };
    const unm = ([x, y]) => [x * 360 - 180, 360 / Math.PI * Math.atan(Math.exp((1 - 2 * y) * Math.PI)) - 90];
    function target(tc) {
      for (let i = 0; i < SHOTS.length; i++) {
        const A = SHOTS[i], B = SHOTS[(i + 1) % SHOTS.length], end = A.t + A.d, bt = B.t || C;
        if (tc >= A.t && tc < end) return A.f(tc);
        if (tc >= end && tc < bt) {
          /* a flight from A to B: both ends keep tracking their riders; zoom dips to keep both in view, like flyTo */
          const u = (tc - end) / (bt - end), e = ease(u), a = A.f(end), bNow = B.f(bt === C ? tc - C : tc);
          const ma = mpx(a.c), mb = mpx(bNow.c), dist = Math.hypot(ma[0] - mb[0], ma[1] - mb[1]);
          const zFit = Math.log2(Math.max(1e-9, W() / 512 / Math.max(1e-9, dist * 1.25)));
          const zl = lerp(a.z, bNow.z, e), dip = Math.max(0, zl - Math.min(zFit, a.z, bNow.z)) * Math.sin(Math.PI * u);
          const cu = smooth(clamp((u - .08) / .84, 0, 1));
          return { c: unm([lerp(ma[0], mb[0], cu), lerp(ma[1], mb[1], cu)]), z: zl - dip, p: lerp(a.p, bNow.p, e) - 12 * Math.sin(Math.PI * u), b: a.b + angD(a.b, bNow.b) * e };
        }
      }
      return SHOTS[0].f(0);
    }

    /* keep every focus point in the lower part of the screen, clear of the headline */
    map.setPadding({ top: Math.round(H() * .5), bottom: 0, left: 0, right: 0 });
    const c0 = map.getCenter(), start = { c: [c0.lng, c0.lat], z: map.getZoom(), p: map.getPitch(), b: map.getBearing() };
    const cam = { x: 0, y: 0, z: start.z, p: start.p, b: start.b }; [cam.x, cam.y] = mpx(start.c);
    const T_IN = 3.2; /* first flight, from wherever the map is, into the first shot */
    let t0 = performance.now(), last = t0;
    const zk = () => { const z = map.getZoom(), k = Math.max(.5, Math.min(1, Math.pow(2, (z - 16) * .35))); box.style.setProperty('--cinz', k.toFixed(3)); box.classList.toggle('cin-far', z < 14.2); };
    const frame = now => {
      if (dead) return;
      const tAbs = (now - t0) / 1000 * SPEED, dt = Math.min(.05, (now - last) / 1000) * SPEED; last = now;
      const tc = mod(tAbs - T_IN, C);
      place(tc, tAbs);
      let tg;
      if (tAbs < T_IN) { const u = ease(tAbs / T_IN), b = SHOTS[0].f(tAbs - T_IN); const ma = mpx(start.c), mb = mpx(b.c);
        tg = { c: unm([lerp(ma[0], mb[0], u), lerp(ma[1], mb[1], u)]), z: lerp(start.z, b.z, u), p: lerp(start.p, b.p, u), b: start.b + angD(start.b, b.b) * u }; }
      else tg = target(tc);
      /* final gentle low-pass: removes any kink where a flight meets a shot */
      const k = 1 - Math.exp(-dt / .28), m = mpx(tg.c);
      cam.x += (m[0] - cam.x) * k; cam.y += (m[1] - cam.y) * k; cam.z += (tg.z - cam.z) * k; cam.p += (tg.p - cam.p) * k; cam.b += angD(cam.b, tg.b) * k;
      map.jumpTo({ center: unm([cam.x, cam.y]), zoom: cam.z, pitch: clamp(cam.p, 0, 70), bearing: cam.b });
      zk();
      raf = requestAnimationFrame(frame);
    };
    /* everything fades in together */
    requestAnimationFrame(() => marks.forEach(m => { const e = m.getElement(); if (/cin-(r|nt|g)\b/.test(e.className)) e.classList.add('on'); }));
    raf = requestAnimationFrame(frame);
    const clean = () => { marks.forEach(m => { try { m.remove(); } catch (_) {} }); marks.length = 0; try { map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); } catch (_) {} };
    const h = { done: new Promise(() => {}), stop() { dead = true; cancelAnimationFrame(raf); clean(); },
      /* for previews/tests: jump the world to a moment of the cycle */
      tc() { return mod((performance.now() - t0) / 1000 * SPEED - T_IN, C); },
      seek(s) { t0 = performance.now() - (s + T_IN) * 1000 / SPEED; const tg = target(mod(s, C)), m = mpx(tg.c); cam.x = m[0]; cam.y = m[1]; cam.z = tg.z; cam.p = tg.p; cam.b = tg.b; } };
    window.PLCinema.cur = h; return h;
  }
  window.PLCinema = { run: world, world };
})();

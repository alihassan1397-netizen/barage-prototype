/* Pitlean website hero: a staged "drone shot" scene (Ali 10:13Z Dec 16).
   1. Low drone camera glides down Sheikh Zayed Road by Downtown, slightly faster than a crew of riders,
      with a slow float; speed cameras sit by the road and the crew gets a "Speed camera ahead" alert.
   2. The camera pulls out over the city: friend groups riding together in clusters in different areas.
   3. One rider in a group stops: crash detected, the crew is alerted.
   It's a showcase loop drawn on the hero map, not live data. PLCinema.run(map, ml) -> Promise (resolves when done). */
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
  .cin-tag{position:absolute;left:50%;bottom:38px;transform:translateX(-50%);white-space:nowrap;font:600 11px/1 Inter,system-ui,sans-serif;color:#fff;
    background:rgba(18,18,20,.82);border:1px solid rgba(255,255,255,.14);padding:5px 8px;border-radius:999px;letter-spacing:.01em}
  .cin-r{opacity:0;transition:opacity .6s ease}
  .cin-r.on{opacity:1}
  .cin-g,.cin-crash,.cin-card,.cin-cam{transition:opacity .6s ease}
  .cin-fade{opacity:0!important}
  .cin-nt{display:flex;align-items:center;gap:5px;opacity:0;transition:opacity .6s ease;pointer-events:none}
  .cin-nt.on{opacity:1}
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
  .cin-g{font:700 12px/1 Inter,system-ui,sans-serif;color:#fff;background:rgba(18,18,20,.86);border:1px solid rgba(255,255,255,.16);border-radius:999px;
    padding:6px 10px 6px 6px;display:flex;align-items:center;gap:6px;white-space:nowrap;transform:translateY(-26px);opacity:0;transition:opacity .5s;pointer-events:none}
  .cin-g.on{opacity:1}
  .cin-g i{width:8px;height:8px;border-radius:50%;background:#2ecc71;box-shadow:0 0 8px #2ecc71}
  .cin-g span{color:rgba(255,255,255,.6);font-weight:600}
  .cin-crash{width:18px;height:18px;border-radius:50%;background:#e8304a;box-shadow:0 0 0 0 rgba(232,48,74,.7);animation:cinCrash 1s ease-out infinite;pointer-events:none}
  @keyframes cinCrash{0%{box-shadow:0 0 0 0 rgba(232,48,74,.75)}100%{box-shadow:0 0 0 46px rgba(232,48,74,0)}}
  .cin-card{display:flex;align-items:center;gap:10px;background:rgba(18,18,20,.94);border:1px solid rgba(232,48,74,.6);border-radius:16px;padding:10px 14px 10px 10px;
    color:#fff;font:600 13px/1.25 Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.55);transform:translateY(-40px) scale(.92);opacity:0;transition:opacity .4s, transform .4s cubic-bezier(.2,1.4,.4,1);pointer-events:none;white-space:nowrap}
  .cin-card.on{opacity:1;transform:translateY(-48px) scale(1)}
  .cin-card img{width:30px;height:30px}
  .cin-card small{display:block;color:rgba(255,255,255,.6);font-weight:500;font-size:11.5px;margin-top:2px}`;
  let styled = false;
  function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.append(s); }
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 2.5 19.5 20 12 16.2 4.5 20z" fill="#fff" stroke="#e8304a" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const ARROW_W = '<svg viewBox="0 0 24 24"><path d="M12 2.5 19.5 20 12 16.2 4.5 20z" fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>';

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function run(map, ml) {
    style();
    let dead = false; const marks = [];
    const mk = (el, ll, o) => { const m = new ml.Marker(Object.assign({ element: el }, o || {})).setLngLat(ll).addTo(map); marks.push(m); return m; };
    const clean = () => { marks.forEach(m => { try { m.remove(); } catch (_) {} }); marks.length = 0; };
    const done = new Promise(async resolve => {
      try {
        /* ---------- 1. the drone run down Sheikh Zayed Road ---------- */
        const NE = 13; /* north-east carriageway sits ~13 m right of the centreline */
        const crew = [
          { n: 'ali', lane: 1, gap: 0, side: 1 }, { n: 'sara', lane: 0, gap: -26, side: -1 }, { n: 'omar', lane: 2, gap: -44, side: 1 }, { n: 'zay', lane: 1, gap: -70, side: -1 }];
        /* the arrow turns with the road; the name tag is its own marker so it stays upright and never spins (Ali 11:36Z) */
        crew.forEach((c, i) => {
          const el = document.createElement('div'); el.className = 'cin-r' + (i ? ' fr' : ''); el.innerHTML = i ? ARROW_W : ARROW;
          c.m = mk(el, [SZR[0][0], SZR[0][1]], { rotationAlignment: 'map', pitchAlignment: 'viewport' });
          const tg = document.createElement('div'); tg.className = 'cin-nt ' + (c.side > 0 ? 'r' : 'l'); tg.innerHTML = `<b>${c.n}</b><i>0 km/h</i>`;
          if (i === 0) { const a = document.createElement('div'); a.className = 'cin-alert'; a.innerHTML = `<img src="${ROOT}pl/ic/cam.webp" alt=""><span>Speed camera in 300 m</span>`; tg.append(a); c.alert = a; }
          c.sp = tg.querySelector('i'); c.t = mk(tg, [SZR[0][0], SZR[0][1]], { anchor: c.side > 0 ? 'left' : 'right' });
        });
        const camsAt = [1350, 2450];
        camsAt.forEach(s => { const p = at(s, NE + 16); const el = document.createElement('div'); el.className = 'cin-cam'; mk(el, [p.lng, p.lat]); });
        /* helicopter follow cam (Ali 11:36Z): eases in from the Downtown view, then flies with the crew from behind and above,
           slowly orbiting a little; every camera value is low-pass filtered so there are no hiccups. The crew rides in the lower
           part of the screen (map padding), clear of the headline. */
        const V = 27.5, T1 = 13, s0 = 650;   /* ~99 km/h, inside the 100 limit */
        const H = map.getContainer().clientHeight;
        const p0 = at(s0, NE);
        map.easeTo({ padding: { top: Math.round(H * .52), bottom: 0, left: 0, right: 0 }, duration: 0 });
        await new Promise(r => { map.flyTo({ center: [p0.lng, p0.lat], zoom: 16.3, pitch: 62, bearing: p0.h - 18, duration: 2600, curve: 1.15, essential: true,
          easing: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 }); map.once('moveend', r); setTimeout(r, 3200); });
        crew.forEach(c => { c.m.getElement().classList.add('on'); c.t.getElement().classList.add('on'); });
        if (dead) return resolve();
        const cam = { x: p0.lng, y: p0.lat, b: p0.h - 18, z: 16.3, p: 62 };
        let last = performance.now();
        const t0 = performance.now();
        await new Promise(res => {
          const step = now => {
            if (dead) return res();
            const t = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
            const u = clamp(t / T1, 0, 1), sp = s0 + V * t;
            crew.forEach((c, i) => {
              const p = at(sp + c.gap + Math.sin(t * .45 + i * 1.7) * 2.5, NE - 3.6 + c.lane * 3.6);
              c.m.setLngLat([p.lng, p.lat]); c.m.setRotation(p.h); c.t.setLngLat([p.lng, p.lat]);
              if ((i + Math.floor(t * 2)) % 2 === 0 || t < .1) c.sp.textContent = Math.round(97 + Math.sin(t * .7 + i * 2) * 2.2) + ' km/h';
            });
            const next = camsAt.find(x => x > sp); const d = next ? next - sp : 1e9;
            if (crew[0].alert) { crew[0].alert.classList.toggle('on', d < 320 && d > 40); if (d < 320) crew[0].alert.lastChild.textContent = 'Speed camera in ' + Math.max(50, Math.round(d / 50) * 50) + ' m'; }
            /* target: the middle of the pack, a slow orbit from -18 to +16 degrees, gently lower and closer */
            const tp = at(sp - 30, NE), tb = tp.h - 18 + 34 * ease(u), tz = 16.3 + .35 * ease(u), tpi = 62 + 6 * ease(u);
            const k = 1 - Math.exp(-dt * 3.2);   /* critically damped follow */
            cam.x += (tp.lng - cam.x) * k; cam.y += (tp.lat - cam.y) * k;
            cam.b += (((tb - cam.b + 540) % 360) - 180) * k; cam.z += (tz - cam.z) * k; cam.p += (tpi - cam.p) * k;
            map.jumpTo({ center: [cam.x, cam.y], zoom: cam.z, bearing: cam.b, pitch: cam.p });
            if (t >= T1) return res();
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
        crew.forEach(c => { c.m.getElement().classList.remove('on'); c.t.getElement().classList.remove('on'); });
        if (dead) return resolve();
        /* ---------- 2. pull out: friend groups riding all over the city ---------- */
        const SZRP = { len: LEN, at: (x, side) => at(x, side) };
        const groups = [
          { n: 'SZR night crew', k: 4, p: SZRP, s0: 650 + V * T1 + 250, side: NE },
          { n: 'Jumeirah cruisers', k: 5, p: mkPath(GP.jum), s0: 900 },
          { n: 'Al Quoz crew', k: 3, p: mkPath(GP.quoz), s0: 900 },
          { n: 'Al Khail riders', k: 6, p: mkPath(GP.khail), s0: 1200 },
          { n: 'Business Bay', k: 3, p: mkPath(GP.bb), s0: 900 },
          { n: 'Meydan loop', k: 4, p: mkPath(GP.meydan), s0: 900 }];
        groups.forEach(g => { g.c = g.p.at(g.s0, 0); });
        const dots = [];
        groups.forEach((g, gi) => {
          const lab = document.createElement('div'); lab.className = 'cin-g'; lab.innerHTML = `<i></i>${g.n} <span>· ${g.k}</span>`;
          g.lab = lab; g.lm = mk(lab, [g.c.lng, g.c.lat], { anchor: 'bottom' });
          for (let j = 0; j < g.k; j++) { const el = document.createElement('div'); el.className = 'cin-r sm' + (j ? ' fr' : ''); el.innerHTML = j ? ARROW_W : ARROW;
            const m = mk(el, [g.c.lng, g.c.lat], { rotationAlignment: 'map', pitchAlignment: 'viewport' }); dots.push({ g, j, m, gi }); setTimeout(() => el.classList.add('on'), 900 + gi * 250); }
        });
        crew.forEach(c => { try { c.m.remove(); c.t.remove(); } catch (_) {} });
        map.flyTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, easing: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, center: [55.272, 25.178], zoom: 12.3, pitch: 50, bearing: 6, offset: [0, Math.round(map.getContainer().clientHeight * .2)], duration: 4200, curve: 1.2, essential: true });
        const t2 = performance.now(); let crashAt = 0, crashed = false; const crashG = groups[1];
        await new Promise(res => {
          const step = now => {
            if (dead) return res();
            const t = (now - t2) / 1000;
            dots.forEach(d => {
              /* a pack riding its road: single file with a loose two-lane stagger, ~28 m/s */
              const g = d.g; let along = g.s0 + t * 28 - d.j * 240 + Math.sin(t * .6 + d.j) * 6;
              if (g === crashG && crashed && d.j === 2) along = crashAt;
              const q = g.p.at(along, (g.side || 0) + (d.j % 2 ? 7 : -7));
              d.m.setLngLat([q.lng, q.lat]); d.m.setRotation(q.h);
              if (d.j === 0) g.lm.setLngLat([q.lng, q.lat]);
              d.ll = [q.lng, q.lat];
              if (g === crashG && d.j === 2) d.pos = d.ll;
            });
            groups.forEach((g, i) => { if (t > 1.2 + i * .25) g.lab.classList.add('on'); });
            /* ---------- 3. a crash in one group ---------- */
            if (!crashed && t > 5.2) {
              crashed = true; const d = dots.find(x => x.g === crashG && x.j === 2); crashAt = crashG.s0 + t * 28 - 2 * 240;
              const ring = document.createElement('div'); ring.className = 'cin-crash'; mk(ring, d.pos);
              const card = document.createElement('div'); card.className = 'cin-card'; card.innerHTML = `<img src="${ROOT}pl/ic/crash.webp" alt=""><div>Crash detected · @maya<small>Jumeirah cruisers alerted, location shared</small></div>`;
              mk(card, d.pos, { anchor: 'bottom' }); requestAnimationFrame(() => card.classList.add('on'));
              map.easeTo({ center: d.pos, zoom: 13.6, pitch: 55, bearing: 0, offset: [0, Math.round(map.getContainer().clientHeight * .24)], duration: 2600, essential: true });
            }
            if (t >= 10.5) return res();
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
        /* soft exit: everything fades before it is removed */
        marks.forEach(m => { try { m.getElement().classList.add('cin-fade'); } catch (_) {} }); await sleep(700);
      } catch (_) {}
      resolve();
    }).then(() => { clean(); });
    return { done, stop() { dead = true; clean(); } };
  }
  window.PLCinema = { run };
})();

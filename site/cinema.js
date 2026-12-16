/* Pitlean website hero: a staged "drone shot" scene (Ali 10:13Z Dec 16).
   1. Low drone camera glides down Sheikh Zayed Road by Downtown, slightly faster than a crew of riders,
      with a little hand-held shake; speed cameras sit by the road and the crew gets a "Speed camera ahead" alert.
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

  const css = `
  .cin-r{width:34px;height:34px;position:relative;pointer-events:none}
  .cin-r svg{width:34px;height:34px;filter:drop-shadow(0 0 6px rgba(232,48,74,.85)) drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .cin-r.fr svg{filter:drop-shadow(0 0 5px rgba(255,255,255,.55)) drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .cin-tag{position:absolute;left:50%;bottom:38px;transform:translateX(-50%);white-space:nowrap;font:600 11px/1 Inter,system-ui,sans-serif;color:#fff;
    background:rgba(18,18,20,.82);border:1px solid rgba(255,255,255,.14);padding:5px 8px;border-radius:999px;letter-spacing:.01em}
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
  .cin-glow{width:90px;height:90px;border-radius:50%;background:radial-gradient(circle,rgba(46,204,113,.38),rgba(46,204,113,0) 65%);pointer-events:none;animation:cinBr 2.4s ease-in-out infinite}
  .cin-glow.red{background:radial-gradient(circle,rgba(232,48,74,.5),rgba(232,48,74,0) 65%)}
  @keyframes cinBr{50%{transform:scale(1.25)}}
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
  /* smooth hand-held shake: a few summed sines */
  const shake = (t, a) => a * (Math.sin(t * 1.7) * .5 + Math.sin(t * 3.1 + 1.3) * .3 + Math.sin(t * 7.3 + .4) * .2);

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
          { n: '@ali', lane: 0, gap: 0 }, { n: '@sara', lane: 1, gap: -14 }, { n: '@omar', lane: 2, gap: -9 }, { n: '@zay', lane: 1, gap: -30 }];
        const pack = crew.map((c, i) => {
          const el = document.createElement('div'); el.className = 'cin-r' + (i ? ' fr' : ''); el.innerHTML = (i ? ARROW_W : ARROW) + (i < 3 ? `<div class="cin-tag">${c.n}</div>` : '');
          if (i === 0) { const a = document.createElement('div'); a.className = 'cin-alert'; a.innerHTML = `<img src="${ROOT}pl/ic/cam.webp" alt="">Speed camera in 300 m`; el.append(a); c.alert = a; }
          c.m = mk(el, [SZR[0][0], SZR[0][1]], { rotationAlignment: 'map', pitchAlignment: 'viewport' }); return c; });
        const camsAt = [1250, 2350];
        camsAt.forEach(s => { const p = at(s, NE + 16); const el = document.createElement('div'); el.className = 'cin-cam'; mk(el, [p.lng, p.lat]); });
        const V = 31, VCAM = 36, T1 = 12;    /* crew ~31 m/s, the drone a little faster so it glides past them */
        const s0 = 700, c0 = s0 + 120;   /* the drone starts just ahead of the crew so they ride in the lower third, then it pulls away over them */
        const t0 = performance.now();
        await new Promise(res => {
          const step = now => {
            if (dead) return res();
            const t = (now - t0) / 1000;
            const sp = s0 + V * t;
            crew.forEach((c, i) => { const wob = Math.sin(t * 1.3 + i * 2) * 0.6; const p = at(sp + c.gap + Math.sin(t * .7 + i) * 2, NE - 2 + c.lane * 3.6 + wob); c.m.setLngLat([p.lng, p.lat]); c.m.setRotation(p.h); });
            /* the alert shows while the next camera is 80-300 m ahead */
            const next = camsAt.find(s => s > sp); const d = next ? next - sp : 1e9;
            if (crew[0].alert) { crew[0].alert.classList.toggle('on', d < 320 && d > 40); if (d < 320) crew[0].alert.lastChild.textContent = 'Speed camera in ' + Math.max(50, Math.round(d / 50) * 50) + ' m'; }
            const sc = c0 + VCAM * t, cp = at(sc, NE + 2 + Math.sin(t * .4) * 6);
            const zin = ease(clamp(t / 1.6, 0, 1));
            map.jumpTo({ center: [cp.lng + shake(t, 0.000018), cp.lat + shake(t + 9, 0.000016)], zoom: 15.6 + 1.5 * zin + shake(t + 3, 0.04),
              bearing: cp.h + 8 * Math.sin(t * .35) + shake(t + 5, 0.9), pitch: 70 + shake(t + 7, 1.2) });
            if (t >= T1) return res();
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
        if (dead) return resolve();
        /* ---------- 2. pull out: friend groups riding all over the city ---------- */
        const groups = [
          { n: 'SZR night crew', k: 4, c: at(700 + V * T1 + 400, NE) },
          { n: 'Jumeirah cruisers', k: 5, c: { lng: 55.2405, lat: 25.2050, h: 40 } },
          { n: 'Al Quoz crew', k: 3, c: { lng: 55.2330, lat: 25.1560, h: -45 } },
          { n: 'Al Khail riders', k: 6, c: { lng: 55.3060, lat: 25.1700, h: 30 } },
          { n: 'Business Bay', k: 3, c: { lng: 55.2780, lat: 25.1830, h: -60 } },
          { n: 'Meydan loop', k: 4, c: { lng: 55.3120, lat: 25.1460, h: 120 } }];
        const dots = [];
        groups.forEach((g, gi) => {
          const lab = document.createElement('div'); lab.className = 'cin-g'; lab.innerHTML = `<i></i>${g.n} <span>· ${g.k}</span>`;
          g.glow = document.createElement('div'); g.glow.className = 'cin-glow'; g.gm = mk(g.glow, [g.c.lng, g.c.lat]);
          g.lab = lab; g.lm = mk(lab, [g.c.lng, g.c.lat], { anchor: 'bottom' });
          for (let j = 0; j < g.k; j++) { const el = document.createElement('div'); el.className = 'cin-r' + (j ? ' fr' : ''); el.innerHTML = j ? ARROW_W : ARROW; el.style.transform += ''; el.firstChild.style.width = el.firstChild.style.height = '16px'; el.style.width = el.style.height = '16px';
            const m = mk(el, [g.c.lng, g.c.lat], { rotationAlignment: 'map', pitchAlignment: 'map' }); dots.push({ g, j, m, gi }); }
        });
        crew.forEach(c => { try { c.m.remove(); } catch (_) {} });
        map.flyTo({ center: [55.272, 25.172], zoom: 11.9, pitch: 50, bearing: 6, offset: [0, Math.round(map.getContainer().clientHeight * .2)], duration: 3200, curve: 1.2, essential: true });
        const t2 = performance.now(); let crashAt = 0, crashed = false; const crashG = groups[1];
        await new Promise(res => {
          const step = now => {
            if (dead) return res();
            const t = (now - t2) / 1000;
            dots.forEach(d => {
              const g = d.g, r = (g.c.h || 0) * Math.PI / 180, off = (d.j % 2 ? 1 : -1) * 6;
              let along = ((t * 32) % 600) - 300 - d.j * 22; if (g === crashG && crashed && d.j === 2) along = crashAt;
              const x = Math.sin(r) * along + Math.cos(r) * off, y = Math.cos(r) * along - Math.sin(r) * off;
              d.m.setLngLat([g.c.lng + x / KX, g.c.lat + y / KY]); d.m.setRotation(g.c.h || 0);
              if (d.j === 0) { const ll = [g.c.lng + x / KX, g.c.lat + y / KY]; g.gm.setLngLat(ll); g.lm.setLngLat(ll); }
              if (g === crashG && d.j === 2) d.pos = [g.c.lng + x / KX, g.c.lat + y / KY];
            });
            groups.forEach((g, i) => { if (t > 1.2 + i * .25) g.lab.classList.add('on'); });
            /* ---------- 3. a crash in one group ---------- */
            if (!crashed && t > 5.2) {
              crashed = true; const d = dots.find(x => x.g === crashG && x.j === 2); crashAt = ((t * 32) % 600) - 300 - 2 * 22; crashG.glow.classList.add('red');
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
        await sleep(200);
      } catch (_) {}
      resolve();
    }).then(() => { clean(); });
    return { done, stop() { dead = true; clean(); } };
  }
  window.PLCinema = { run };
})();

/* Pitlean "Bored" places (Ali 11:52Z Dec 17): a compass button under Speed on the Live map. Off (default) = no places on
   the map. On = public, nice-view spots across the GCC (viewpoints, beaches, corniches, parks, forts, landmarks...) as
   glowing dots in their category colour that shrink as you zoom out but never disappear (same as the petrol and camera
   dots, pl/fuel.js), and only when very zoomed in (z15.5+) a small glowing diamond with the place's icon and name.
   Tap = name + Google Maps / Waze / Apple Maps. Replaces the old red heart landmark pins (.m3lm, not the suggested places).
   Data: pitlean.com/osm/gcc/places.json, built weekly by .github/workflows/osm-data.yml (c) OpenStreetMap contributors,
   ODbL, plus the built-in LMK_BASE spots from index.html. */
(function () {
  'use strict';
  const URL = 'osm/gcc/places.json', ICON = 15.5, KEY = 'pl:bored';
  const OR = '#ff8a1f';   // Ali 18:46Z Dec 17: the Bored button when on and every place dot/diamond are orange
  // category id -> colour, label, 24-unit icon (index = position in places.json "c"; "road" is for built-in scenic roads)
  const CAT = {
    view: ['#ffb020', 'Viewpoint', '<circle cx="7" cy="14" r="3.5"/><circle cx="17" cy="14" r="3.5"/><path d="M10.5 14h3M5 11l2-6h2l1 6M19 11l-2-6h-2l-1 6"/>'],
    beach: ['#2fd3c6', 'Beach', '<path d="M4 20h16M7 20c1-6 4-10 10-12M17 8a8 8 0 0 0-11 1M17 8a8 8 0 0 0-3 9"/><circle cx="18.5" cy="4.5" r="1.6"/>'],
    water: ['#38b6ff', 'Waterfront', '<path d="M3 9c2 0 2-1.6 4.5-1.6S9.5 9 12 9s2-1.6 4.5-1.6S18.5 9 21 9M3 14c2 0 2-1.6 4.5-1.6S9.5 14 12 14s2-1.6 4.5-1.6S18.5 14 21 14M3 19c2 0 2-1.6 4.5-1.6S9.5 19 12 19s2-1.6 4.5-1.6S18.5 19 21 19"/>'],
    park: ['#3ddc84', 'Park', '<path d="M12 21v-6M12 15l-3-3M12 15l3-2.5"/><path d="M12 3a5 5 0 0 1 4.6 6.9A4 4 0 0 1 15 17H9a4 4 0 0 1-1.6-7.1A5 5 0 0 1 12 3z"/>'],
    landmark: ['#ff3d5a', 'Landmark', '<path d="M12 2.5l1.5 4h-3zM10.5 6.5h3l1 11h-5zM7 21l2.5-3.5h5L17 21z"/>'],
    heritage: ['#e7b75f', 'Heritage', '<path d="M4 21V9h3v2h2V9h2v2h2V9h2v2h2V9h3v12M10 21v-4a2 2 0 0 1 4 0v4M3 21h18"/>'],
    desert: ['#ff8a3d', 'Desert', '<path d="M2 18c3-5 6-7 9-7s5 3 7 5M9 20c3-3 6-4 13-3M2 21h20"/><circle cx="17" cy="6" r="2.2"/>'],
    mountain: ['#c9c9d1', 'Mountain', '<path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M7.2 11l1.8 1.6L11 11"/>'],
    road: ['#b07cff', 'Scenic road', '<path d="M9 3 4 21M15 3l5 18M12 5v2M12 11v2M12 17v2"/>']
  };
  const LMK_CAT = { 'Scenic road': 'road', 'Landmark': 'landmark', 'Ride destination': 'landmark', 'Meet spot': 'water', 'Cafe stop': 'landmark' };
  const maps = new Set();
  let data = null, loading = false;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const on = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };
  const icon = (k, s, col, w) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${(CAT[k] || CAT.landmark)[2]}</svg>`;

  const css = document.createElement('style');
  css.textContent = `
.m3lm:not(.plpl){display:none!important}
.lrail .rb.bd{background:linear-gradient(145deg,rgba(255,138,31,.55),rgba(255,98,0,.38))!important;box-shadow:0 0 18px rgba(255,138,31,.55),0 8px 22px rgba(0,0,0,.35)!important;color:#fff!important}
.lrail .rb.bd small{color:#fff!important}
.pldm{position:relative;width:0;height:0;cursor:pointer;opacity:0;transition:opacity .25s}.pldm.in{opacity:1}
.pldm .d{position:absolute;left:-9px;top:-23px;width:18px;height:18px;transform:rotate(45deg);border-radius:5px 5px 1.5px 5px;background:var(--c);box-shadow:0 0 10px var(--c),0 2px 5px rgba(0,0,0,.6);display:grid;place-items:center}
.pldm .d svg{transform:rotate(-45deg)}
.pldm .g{position:absolute;left:-3px;top:-2px;width:6px;height:4px;border-radius:50%;background:var(--c);box-shadow:0 0 7px 2px var(--c);opacity:.8}
.pldm .t{position:absolute;left:13px;top:-21px;font:800 10.5px/1.2 "Barlow Condensed",sans-serif;letter-spacing:.3px;text-transform:uppercase;color:#fff;white-space:nowrap;max-width:170px;overflow:hidden;text-overflow:ellipsis;-webkit-text-stroke:2.6px rgba(5,5,6,.9);paint-order:stroke fill}`;
  document.head.appendChild(css);

  function load() {
    if (data || loading) return; loading = true;
    const feats = [];
    try { for (const l of (typeof LMK_BASE !== 'undefined' ? LMK_BASE : [])) feats.push(feat(l.lat, l.lng, LMK_CAT[l.kind] || 'landmark', l.n)); } catch (_) {}
    const done = () => { data = { type: 'FeatureCollection', features: feats }; for (const m of maps) { try { const s = m.getSource('plbd'); s && s.setData(data); dm(m); } catch (_) { maps.delete(m); } } };
    fetch(URL, { cache: 'default' }).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => {
      const C = j.c || [], nb = feats.length, near = (a, b) => Math.abs(a[1] - b[0]) < .004 && Math.abs(a[0] - b[1]) < .004;
      for (const x of j.p || []) {
        if (feats.slice(0, nb).some(f => near(f.geometry.coordinates, x))) continue;   // a built-in spot already there
        feats.push(feat(x[0], x[1], C[x[2]] || 'landmark', x[3]));
      }
      done();
    }).catch(() => { done(); });
  }
  function feat(lat, lng, k, n) { return { type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { k, n: n || CAT[k][1] } }; }

  const LAYERS = ['plbdg', 'plbdd'];
  function vis(m) {
    const v = on() ? 'visible' : 'none';
    for (const id of LAYERS) try { m.getLayer(id) && m.setLayoutProperty(id, 'visibility', v); } catch (_) {}
    dm(m);
  }
  function set(v) {
    try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (_) {}
    if (v) load();
    for (const m of maps) vis(m);
    btn();
  }

  function addTo(m) {
    if (!m || maps.has(m)) return; maps.add(m); m._pldm = new Map();
    const go = () => {
      try {
        if (!m.getSource('plbd')) m.addSource('plbd', { type: 'geojson', data: data || { type: 'FeatureCollection', features: [] }, attribution: '© OpenStreetMap contributors' });
        const Z = ['zoom'], before = m.getLayer('plfuelg') ? 'plfuelg' : (m.getLayer('plosmcamg') ? 'plosmcamg' : undefined);   // petrol + cameras stay on top
        const col = OR;
        // same sizes and fades as the petrol dots (pl/fuel.js), so all map dots behave alike
        const dotOp = ['interpolate', ['linear'], Z, 3, .35, 6, .6, 8.41, 1, ICON - .15, 1, ICON + .15, 0];
        const glowOp = ['interpolate', ['linear'], Z, 3, .06, 6, .18, 8.41, .45, 11.5, .6, ICON - .15, .6, ICON + .15, 0];
        const R = (g, a, b) => ['interpolate', ['exponential', 1.464], Z, 3, g, 8.41, a, 11.5, b * .55, 13.8, b * .7, 15.3, b];   // Ali 05:49Z Dec 18: smaller at city zoom so dots aren't mistaken for riders
        if (!m.getLayer('plbdg')) m.addLayer({ id: 'plbdg', type: 'circle', source: 'plbd', maxzoom: ICON + .2,
          paint: { 'circle-color': col, 'circle-radius': R(.6, 2.8, 9.1), 'circle-blur': 1, 'circle-opacity': glowOp, 'circle-pitch-scale': 'viewport' } }, before);
        if (!m.getLayer('plbdd')) m.addLayer({ id: 'plbdd', type: 'circle', source: 'plbd', maxzoom: ICON + .2,
          paint: { 'circle-color': col, 'circle-radius': R(.35, .8, 2.6), 'circle-stroke-color': 'rgba(255,255,255,.85)', 'circle-stroke-width': R(0, .4, 1.3),
            'circle-opacity': dotOp, 'circle-stroke-opacity': dotOp, 'circle-pitch-scale': 'viewport' } }, before);
        vis(m);
      } catch (_) {}
    };
    m.on('click', e => {
      try {
        if (!on()) return;
        const p = e.point, L = ['plbdd'].filter(id => m.getLayer(id));
        const f = L.length && m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: L })[0];
        if (!f) return;
        const top = ['plosmcam', 'plosmcamd', 'plfueli', 'plfueld'].filter(id => m.getLayer(id));
        if (top.length && m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: top }).length) return;   // a camera / station on top wins
        const oe = e.originalEvent, r = m.getContainer().getBoundingClientRect();
        menu(f.geometry.coordinates, f.properties, oe && oe.clientX != null ? [oe.clientX, oe.clientY] : [r.left + p.x, r.top + p.y]);
      } catch (_) {}
    });
    m.on('moveend', () => dm(m));
    m.on('zoom', e => { if (!(e && e.originalEvent) && m.isEasing && m.isEasing()) return; if ((m.getZoom() >= ICON - .2) !== !!m._pldmZ) dm(m); });   // a code flight (map launch) waits for its moveend: no 80 new markers mid-flight
    m.on('styledata', () => { if (!m.getSource('plbd')) go(); });
    if (m.isStyleLoaded()) go(); else m.once('load', go);
  }

  // street level: small glow diamonds with the name, as DOM markers for the places in view only
  function dm(m) {
    const ml = window.maplibregl, M = m._pldm; if (!ml || !M) return;
    const z = m.getZoom(), show = on() && data && z >= ICON - .2; m._pldmZ = z >= ICON - .2;
    const want = new Set();
    if (show) {
      const b = m.getBounds(), w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth();
      for (const f of data.features) {
        const [x, y] = f.geometry.coordinates;
        if (x < w || x > e || y < s || y > n) continue;
        const id = x.toFixed(5) + ',' + y.toFixed(5); want.add(id);
        if (M.has(id) || want.size > 80) continue;
        const k = f.properties.k, el = document.createElement('div');
        el.className = 'pldm'; el.style.setProperty('--c', OR);
        el.innerHTML = `<div class="g"></div><div class="d">${icon(k, 10, '#111', 2.6)}</div><div class="t">${esc(f.properties.n)}</div>`;
        el.setAttribute('role', 'button'); el.setAttribute('aria-label', f.properties.n + ', ' + (CAT[k] || CAT.landmark)[1]);
        el.addEventListener('click', ev => { ev.stopPropagation(); menu([x, y], f.properties, [ev.clientX, ev.clientY]); });
        M.set(id, new ml.Marker({ element: el, anchor: 'center' }).setLngLat([x, y]).addTo(m));
        requestAnimationFrame(() => el.classList.add('in'));
      }
    }
    for (const [id, mk] of M) if (!want.has(id)) { mk.remove(); M.delete(id); }
  }

  function menu([lng, lat], p, at) {
    const ll = lat.toFixed(6) + ',' + lng.toFixed(6), c = CAT[p.k] || CAT.landmark;
    const html = `<div class="tmh"><b>${esc(p.n)}</b><span>${esc(c[1])}</span></div><a href="https://www.google.com/maps/dir/?api=1&destination=${ll}" target="_blank" rel="noopener"><span class="mi g">G</span>Google Maps</a><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener"><span class="mi w">W</span>Waze</a><a href="https://maps.apple.com/?daddr=${ll}" target="_blank" rel="noopener"><span class="mi a"></span>Apple Maps</a>`;
    if (typeof tapMenu !== 'function') { location.href = 'https://www.google.com/maps/dir/?api=1&destination=' + ll; return; }
    setTimeout(() => tapMenu(at, html), 60);
  }

  // the button (index.html puts #lrBd under Speed); click is delegated so a re-rendered rail keeps working
  function btn() {
    const b = document.getElementById('lrBd'); if (!b) return;
    const v = on(); b.classList.toggle('on', v); b.classList.toggle('bd', v);
    b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', 'Bored: places to ride to ' + (v ? 'shown' : 'hidden'));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#lrBd'); if (!b) return;
    e.stopPropagation(); const v = !on(); set(v);
    try { window.plHaptic && plHaptic('light'); } catch (_) {}
    if (typeof toast === 'function') toast(v ? 'Bored? Here are places to ride to' : 'Places hidden');
  }, true);

  function hook(name) {
    const prev = window[name];
    window[name] = function (m3) {
      try { prev && prev.apply(this, arguments); } catch (_) {}
      btn();
      if (!m3) return;
      const ready = () => { try { const m = m3.map; if (!m || !m.addLayer) return; if (on()) load(); addTo(m); } catch (_) {} };
      if (m3.map) ready(); else if (m3.ready && m3.ready.then) m3.ready.then(() => setTimeout(ready, 0)).catch(() => {}); else setTimeout(ready, 1500);
    };
  }
  hook('plLive'); hook('plRide');
  window.PLBORED = { load, on, set, get n() { return data ? data.features.length : 0; } };
})();

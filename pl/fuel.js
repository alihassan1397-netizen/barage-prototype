/* Pitlean petrol stations on the Live and ride maps (Ali 10:49Z Dec 17: design 1, glow dot with a pump; BLUE since Ali 11:44Z, green is for riders).
   Behaves like the OpenStreetMap speed cameras (pl/osmspeed.js): a glowing blue dot that keeps shrinking as you zoom out
   but never disappears (Ali 11:11Z Dec 17), and at street level (z15.5+) each dot turns into a blue pump icon. Tap = name + directions.
   Data: pitlean.com/osm/w/ (whole world, .github/workflows/osm-world.yml), else pitlean.com/osm/gcc/fuel.json (osm-data.yml).
   (c) OpenStreetMap contributors, ODbL. */
(function () {
  'use strict';
  const URL = 'osm/gcc/fuel.json', GCC = [34.0, 12.0, 60.5, 32.5];
  const ICON = 15.5;   // dots swap to the pump icon around ICON (same swap as cameras)
  const maps = new Set();
  let data = null, loading = false, LIB = null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pt = (lng, lat, b, n) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { b: b || '', n: n || '' } });
  const push = () => { for (const m of maps) { try { const s = m.getSource('plfuel'); s && s.setData(data); } catch (_) { maps.delete(m); } } };

  // Worldwide (Ali 12:54Z Dec 17, "dots for the whole world"): osm/w/fuel0.json = one dot per 0.1 degree for the whole
  // globe (loaded at any zoom), and once you zoom in (z7+) the full stations of the 10 degree squares in view
  // (osm/w/fuel/<cx>_<cy>.json, with brand + name) replace those dots. Built by .github/workflows/osm-world.yml.
  // Until that data is there (or if it fails) the Gulf file is used as before.
  const W = { ok: null, cells: null, ov: new Map(), full: new Map(), want: new Set() };
  const cellOf = (lng, lat) => Math.floor((lng + 180) / 10) + '_' + Math.floor((lat + 90) / 10);
  function world() {
    if (W.ok !== null || W.busy) return; W.busy = 1;
    fetch('osm/w/fuel0.json', { cache: 'default' }).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => {
      const p = j.p || [];
      for (let i = 0; i + 1 < p.length; i += 2) {
        const lat = p[i] / 100, lng = p[i + 1] / 100, k = cellOf(lng, lat);
        let a = W.ov.get(k); if (!a) W.ov.set(k, a = []);
        a.push(pt(lng, lat));
      }
      W.cells = new Set(j.cells || []); W.ok = true; rebuild();
      for (const m of maps) try { look(m); } catch (_) {}
    }).catch(() => { W.ok = false; for (const m of maps) try { look(m); } catch (_) {} });
  }
  function rebuild() {
    const f = [];
    for (const [k, a] of W.ov) if (!W.full.has(k) || !Array.isArray(W.full.get(k))) for (const x of a) f.push(x);
    for (const a of W.full.values()) if (Array.isArray(a)) for (const x of a) f.push(x);
    data = { type: 'FeatureCollection', features: f }; push();
  }
  function cell(k) {
    if (W.full.has(k) || !W.cells.has(k)) return;
    W.full.set(k, null);
    fetch('osm/w/fuel/' + k + '.json', { cache: 'default' }).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => {
      const B = j.b || [];
      W.full.set(k, (j.f || []).map(x => pt(x[1], x[0], B[x[2]], x[3])));
      // keep at most 12 squares in memory: drop the oldest ones that are not in view
      for (const o of W.full.keys()) { if (W.full.size <= 12) break; if (!W.want.has(o) && o !== k) W.full.delete(o); }
      rebuild();
    }).catch(() => W.full.delete(k));
  }
  function look(m) {
    if (W.ok === null) return world();
    if (W.ok === false) {   // Gulf only (old data): fetch the stations once the map is over the Gulf
      const c = m.getCenter(); if (m.getZoom() >= 4 && c.lng >= GCC[0] && c.lng <= GCC[2] && c.lat >= GCC[1] && c.lat <= GCC[3]) load();
      return;
    }
    if (m.getZoom() < 7) return;
    const b = m.getBounds(), w = Math.max(-180, b.getWest()), e = Math.min(179.99, b.getEast()), s = Math.max(-89.9, b.getSouth()), n = Math.min(89.9, b.getNorth());
    W.want = new Set();
    for (let x = Math.floor((w + 180) / 10); x <= Math.floor((e + 180) / 10) && W.want.size < 9; x++)
      for (let y = Math.floor((s + 90) / 10); y <= Math.floor((n + 90) / 10) && W.want.size < 9; y++) W.want.add(x + '_' + y);
    for (const k of W.want) cell(k);
  }

  function load() {
    if (data || loading) return; loading = true;
    fetch(URL, { cache: 'default' }).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => {
      const B = j.b || [];
      data = { type: 'FeatureCollection', features: (j.f || []).map(x => pt(x[1], x[0], B[x[2]], x[3])) };
      push();
    }).catch(() => { loading = false; });
  }

  // the street level icon: blue disc, soft blue glow, white ring, white pump (drawn once, 192 px like pl/ic/cam.webp)
  function pumpIcon() {
    const S = 192, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), m = S / 2;
    const glow = g.createRadialGradient(m, m, 40, m, m, 94);
    glow.addColorStop(0, 'rgba(59,130,246,.6)'); glow.addColorStop(1, 'rgba(59,130,246,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(m, m, 94, 0, 7); g.fill();
    g.fillStyle = '#2563eb'; g.beginPath(); g.arc(m, m, 52, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 7; g.stroke();
    // pump (24-unit glyph scaled into the disc)
    g.save(); g.translate(m - 30, m - 30); g.scale(2.5, 2.5);
    g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(4, 21); g.lineTo(4, 5); g.arcTo(4, 3, 6, 3, 2); g.lineTo(13, 3); g.arcTo(15, 3, 15, 5, 2); g.lineTo(15, 21);
    g.moveTo(3, 21); g.lineTo(16, 21); g.moveTo(7, 8); g.lineTo(12, 8);
    g.moveTo(15, 9); g.lineTo(17, 9); g.arcTo(19, 9, 19, 11, 2); g.lineTo(19, 17); g.arc(20.5, 17, 1.5, Math.PI, 0, true); g.lineTo(22, 8); g.lineTo(19, 5);
    g.stroke(); g.restore();
    return g.getImageData(0, 0, S, S);
  }

  // Settings > Map > Petrol stations (Ali 11:43Z Dec 17): on by default, off = localStorage pl:fuel 'off'
  const on = () => { try { return localStorage.getItem('pl:fuel') !== 'off'; } catch (_) { return true; } };
  function vis(m) { const v = on() ? 'visible' : 'none'; for (const id of ['plfuelg', 'plfueld', 'plfueli']) try { m.getLayer(id) && m.setLayoutProperty(id, 'visibility', v); } catch (_) {} }
  function set(v) { try { v ? localStorage.removeItem('pl:fuel') : localStorage.setItem('pl:fuel', 'off'); } catch (_) {} for (const m of maps) vis(m); }

  function addTo(m) {
    if (!m || maps.has(m)) return; maps.add(m);
    const go = () => {
      try {
        if (!m.hasImage('plfuel')) m.addImage('plfuel', pumpIcon());
        if (!m.getSource('plfuel')) m.addSource('plfuel', { type: 'geojson', data: data || { type: 'FeatureCollection', features: [] }, attribution: '© OpenStreetMap contributors' });
        const Z = ['zoom'], before = m.getLayer('plosmcamg') ? 'plosmcamg' : undefined;   // cameras stay on top
        // Ali 11:44Z Dec 17: on the globe (zoomed far out) thousands of dots were far too bright, so below z8.4 they keep
        // shrinking, never hidden; 11:58Z "Medium" brightness: lighter blue, nearly full opacity; from z8.4 up they match the camera dots exactly.
        const dotOp = ['interpolate', ['linear'], Z, 3, .9, 6, 1, ICON - .15, 1, ICON + .15, 0];
        const glowOp = ['interpolate', ['linear'], Z, 3, .2, 6, .3, 8.41, .4, 11.5, .55, ICON - .15, .55, ICON + .15, 0];
        // camera dot sizes from z8.4 (12px * --rz, see index.html cz()), smaller still below that
        const R = (g, a, b) => ['interpolate', ['exponential', 1.464], Z, 3, g, 8.41, a, 11.5, b * .55, 13.8, b * .7, 15.3, b];   // Ali 05:49Z Dec 18: smaller at city zoom so dots aren't mistaken for riders
        if (!m.getLayer('plfuelg')) m.addLayer({ id: 'plfuelg', type: 'circle', source: 'plfuel', maxzoom: ICON + .2,
          paint: { 'circle-color': ['interpolate', ['linear'], Z, 5, '#5b9bff', 8.41, '#3b82f6'], 'circle-radius': R(.6, 2.8, 9.1), 'circle-blur': 1, 'circle-opacity': glowOp, 'circle-pitch-scale': 'viewport' } }, before);
        if (!m.getLayer('plfueld')) m.addLayer({ id: 'plfueld', type: 'circle', source: 'plfuel', maxzoom: ICON + .2,
          paint: { 'circle-color': ['interpolate', ['linear'], Z, 5, '#5b9bff', 8.41, '#3b82f6'], 'circle-radius': R(.35, .8, 2.6),
            'circle-stroke-color': 'rgba(255,255,255,.85)', 'circle-stroke-width': R(0, .4, 1.3),
            'circle-opacity': dotOp, 'circle-stroke-opacity': dotOp, 'circle-pitch-scale': 'viewport' } }, before);
        if (!m.getLayer('plfueli')) m.addLayer({ id: 'plfueli', type: 'symbol', source: 'plfuel', minzoom: ICON - .2,
          layout: { 'icon-image': 'plfuel', 'icon-size': ['interpolate', ['linear'], Z, ICON, .2, 16.5, .23, 18.5, .28], 'icon-allow-overlap': true,
            'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport' },
          paint: { 'icon-opacity': ['interpolate', ['linear'], Z, ICON - .15, 0, ICON + .15, 1] } }, before);
        vis(m);
      } catch (_) {}
    };
    m.on('click', e => {
      try {
        const p = e.point, L = ['plfueli', 'plfueld'].filter(id => m.getLayer(id));
        const f = L.length && m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: L })[0];
        if (!f) return;
        if (m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: ['plosmcam', 'plosmcamd'].filter(id => m.getLayer(id)) }).length) return;   // a camera on top wins
        menu(m, f, e);
      } catch (_) {}
    });
    m.on('styledata', () => { if (!m.getSource('plfuel')) go(); });
    if (m.isStyleLoaded()) go(); else m.once('load', go);
  }

  // tap: what the station is + Google Maps / Waze / Apple Maps (same menu as a suggested place's "Let's go")
  function menu(m, f, e) {
    const [lng, lat] = f.geometry.coordinates, ll = lat.toFixed(6) + ',' + lng.toFixed(6);
    const b = f.properties.b, n = f.properties.n, title = n || (b ? b + ' petrol station' : 'Petrol station');
    const sub = n && b && n.toLowerCase().indexOf(b.toLowerCase()) < 0 ? b + ' · Petrol station' : 'Petrol station';
    const html = `<div class="tmh"><b>${esc(title)}</b><span>${esc(sub)}</span></div><a href="https://www.google.com/maps/dir/?api=1&destination=${ll}" target="_blank" rel="noopener"><span class="mi g">G</span>Google Maps</a><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener"><span class="mi w">W</span>Waze</a><a href="https://maps.apple.com/?daddr=${ll}" target="_blank" rel="noopener"><span class="mi a"></span>Apple Maps</a>`;
    const oe = e.originalEvent, r = m.getContainer().getBoundingClientRect();
    const at = oe && oe.clientX != null ? [oe.clientX, oe.clientY] : [r.left + e.point.x, r.top + e.point.y];
    if (typeof tapMenu !== 'function') { location.href = 'https://www.google.com/maps/dir/?api=1&destination=' + ll; return; }
    setTimeout(() => tapMenu(at, html), 60);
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
          const lk = () => { try { look(m); } catch (_) {} };
          if (!m._plfuel) { m._plfuel = 1; m.on('moveend', lk); }
          addTo(m); lk();
        } catch (_) {}
      };
      if (m3.map) ready(); else if (m3.ready && m3.ready.then) m3.ready.then(() => setTimeout(ready, 0)).catch(() => {}); else setTimeout(ready, 1500);
    };
  }
  hook('plLive'); hook('plRide');
  window.PLFUEL = { load, on, set, get n() { return data ? data.features.length : 0; } };
})();

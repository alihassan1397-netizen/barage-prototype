/* Hide DOM map markers (cameras, cursors, name tags, pins) when a 3D building
   stands between the camera and the marker. Ali 11:40Z Dec 16.
   DOM markers are always drawn above the WebGL canvas, so we test each marker's
   ground point against the rendered fill-extrusion layers and fade it out
   (class "plocc") while a building covers it.
   Usage: PLOcc.attach(map, { avoid: () => [DOMRect, ...] })  -> { stop() }
   avoid: optional screen rects (page coords) where markers are also hidden. */
(function () {
  if (window.PLOcc) return;
  /* fade with the Web Animations API so the markers' own CSS transitions (glides, pop-ins) stay untouched */
  const css = '.maplibregl-marker.plocc{pointer-events:none!important}';
  function fade(el, hide) {
    el.classList.toggle('plocc', hide);
    const a = el._ploccA; if (a) { try { a.cancel(); } catch (_) {} el._ploccA = null; }
    if (!el.animate) { el.style.visibility = hide ? 'hidden' : ''; return; }
    if (hide) el._ploccA = el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' });
    else { const to = getComputedStyle(el).opacity; el.animate([{ opacity: 0 }, { opacity: to }], { duration: 300, easing: 'ease-in-out' }); }
  }
  let styled = false;
  function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.append(s); }
  /* every marker added to any map registers itself, so we know its lngLat */
  function patch(ml) {
    if (!ml || !ml.Marker || ml.Marker.prototype._plocc) return;
    const P = ml.Marker.prototype, add = P.addTo, rem = P.remove;
    P._plocc = true;
    P.addTo = function (map) { const r = add.apply(this, arguments); try { (map._plMarks || (map._plMarks = new Set())).add(this); this._plMap = map; } catch (_) {} return r; };
    P.remove = function () { try { this._plMap && this._plMap._plMarks && this._plMap._plMarks.delete(this); const e = this.getElement(); if (e._ploccA) { e._ploccA.cancel(); e._ploccA = null; } e.classList.remove('plocc'); } catch (_) {} return rem.apply(this, arguments); };
  }
  function inPoly(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (((a[1] > pt[1]) !== (b[1] > pt[1])) && (pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0])) c = !c; } return c; }
  function inside(f, ll) {
    const g = f.geometry; if (!g) return false; const pt = [ll.lng, ll.lat];
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    return polys.some(p => p[0] && inPoly(pt, p[0]));
  }
  function attach(map, o) {
    o = o || {}; style(); patch(window.maplibregl || o.ml);
    let layers = [], dead = false;
    const scan = () => { try { layers = map.getStyle().layers.filter(l => l.type === 'fill-extrusion').map(l => l.id); } catch (_) { layers = []; } };
    map.on('styledata', scan); scan();
    /* Each frame: cheap checks (on screen? under the headline?) for every marker, but the costly building test
       (queryRenderedFeatures decodes tile geometry on the main thread) only for a few markers per frame, stalest
       first, inside a ~1.5 ms budget. Spreading it out keeps the frame rate smooth (Ali 08:46Z Dec 17). */
    let rr = 0, lastR = 0, run = false;
    const check = () => {
      if (dead) return;
      if (map._removed) { dead = true; clearInterval(iv); return; }
      const set = map._plMarks; if (!set || !set.size) return;
      const box = map.getContainer().getBoundingClientRect();
      const pitch = map.getPitch(), z = map.getZoom();
      const live = pitch > 12 ? layers.filter(id => { try { const L = map.getLayer(id); return L && map.getLayoutProperty(id, 'visibility') !== 'none' && z >= (L.minzoom || 0); } catch (_) { return false; } }) : [];
      const av = o.avoid ? (o.avoid() || []) : [];
      const now = performance.now(), todo = [];
      set.forEach(m => {
        let el, ll; try { el = m.getElement(); ll = m.getLngLat(); } catch (_) { return; }
        if (!el || !ll || el.dataset.noocc != null) return;
        const p = map.project(ll); let hide = false;
        if (p.x < -40 || p.y < -40 || p.x > box.width + 40 || p.y > box.height + 40) { m._occ = false; if (el.classList.contains('plocc')) fade(el, false); return; }
        if (av.length) { const X = box.left + p.x, Y = box.top + p.y; hide = av.some(r => X > r.left && X < r.right && Y > r.top && Y < r.bottom); }
        if (!live.length) m._occ = false; else todo.push([m, p, ll]);
        if (!hide && m._occ) hide = true;
        if (hide !== el.classList.contains('plocc')) fade(el, hide);
      });
      if (!todo.length) return;
      todo.sort((a, b) => (a[0]._occT || 0) - (b[0]._occT || 0));
      const seen = new Map();
      for (let i = 0; i < todo.length; i++) {
        if (performance.now() - now > 1.5 && i >= 1) break;
        const [m, p, ll] = todo[i], k = (p.x >> 3) + ',' + (p.y >> 3);
        let occ = seen.get(k);
        if (occ == null) { let fs = []; try { fs = map.queryRenderedFeatures([p.x, p.y], { layers: live }); } catch (_) {} occ = fs.some(f => !inside(f, ll)); seen.set(k, occ); }
        m._occ = occ; m._occT = now + i * .001;
      }
    };
    const loop = () => { if (dead) { run = false; return; } check(); if (performance.now() - lastR < 600) requestAnimationFrame(loop); else run = false; };
    const onRender = () => { lastR = performance.now(); if (!run) { run = true; requestAnimationFrame(loop); } };
    map.on('render', onRender);
    const iv = setInterval(() => { if (!run) check(); }, 500);
    return { check, stop() { dead = true; clearInterval(iv); try { map.off('render', onRender); map.off('styledata', scan); } catch (_) {} try { (map._plMarks || []).forEach(m => { const e = m.getElement(); if (e.classList.contains('plocc')) fade(e, false); }); } catch (_) {} } };
  }
  window.PLOcc = { attach, patch };
})();

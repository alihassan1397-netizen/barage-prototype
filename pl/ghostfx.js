/* Ghost / Visible map animation (Ali 14:05-14:17Z Dec 17, thread "Design Ghost and Visible map animations").
   Going Ghost (Ali 18:52Z Dec 17, "B Stealth outline", replaces the white-arrow-to-ghost version): the arrow's fill drains away
   leaving a dashed light outline that creeps around, then the outline fades. No sound.
   Going Visible: "C radar": green rings spread out on the map floor and the arrow pops in.
   Used for your own arrow on the Live map and for other riders' arrows (when they go Ghost or Visible).
   Sound: only the Visible ding, and only on the phone of the rider who switched (sfx('visible') in gvsSet). */
(function () {
  'use strict';
  const st = document.createElement('style');
  st.textContent = `
  .m3cur.gxo svg path:nth-child(-n+2){transition:opacity .45s ease;opacity:0}
  .m3cur.gxo svg path:nth-child(3){stroke:#ebebf0;stroke-width:2.4;stroke-dasharray:4.5 4;animation:gxDash 1.1s linear forwards;transition:stroke .3s ease}
  .m3cur.gxo svg{transition:opacity .55s ease .5s;opacity:0}
  @keyframes gxDash{to{stroke-dashoffset:-34}}
  .gxlbf{opacity:0!important;transition:opacity .3s ease!important}
  .m3cur.gxi svg{animation:gxIn .55s cubic-bezier(.34,1.56,.64,1) .22s both}
  @keyframes gxIn{0%{opacity:0;transform:scale(calc(var(--cz,1)*.2))}35%{opacity:1}100%{opacity:1;transform:scale(var(--cz,1))}}
  .gxr{width:2px;height:2px;pointer-events:none;z-index:2}
  .gxr i{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;box-sizing:border-box;border:3px solid #1fae55;border-radius:50%;opacity:0;animation:gxR .8s cubic-bezier(.2,.7,.3,1) forwards}
  .gxr i:nth-child(2){animation-delay:.14s;border-width:2.4px}
  .gxr i:nth-child(3){animation-delay:.28s;border-width:1.8px}
  .gxr b{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle,rgba(31,174,85,.5),rgba(31,174,85,0) 70%);opacity:0;animation:gxD .9s ease-out .2s forwards}
  @keyframes gxR{0%{opacity:.95;width:12px;height:12px;margin:-6px 0 0 -6px}100%{opacity:0;width:170px;height:170px;margin:-85px 0 0 -85px}}
  @keyframes gxD{0%{opacity:0}30%{opacity:1}100%{opacity:0}}
  @media (prefers-reduced-motion:reduce){.m3cur.gxo svg,.m3cur.gxo svg path{transition-duration:.01s!important;transition-delay:0s!important}.m3cur.gxi svg,.gxr i,.gxr b{animation-duration:.01s!important;animation-delay:0s!important}}`;
  document.head.appendChild(st);
  const ml = () => window.maplibregl || (window.PLMAP && PLMAP.lib);
  const mapOf = m => m && (m._map || null);
  let armT = 0;
  const G = window.PLGX = {
    /* your own switch to Visible: the next own arrow that appears plays the radar */
    arm() { armT = Date.now(); },
    armed() { return Date.now() - armT < 6000; },
    /* fade a marker out as a ghost, then remove it (and its name tag) */
    out(m, lb) {
      try {
        const map = mapOf(m), el = m && m.getElement();
        if (!map || !el || !el.isConnected || document.hidden) throw 0;
        if (lb) { try { lb.getElement().classList.add('gxlbf'); } catch (_) {} }
        el.classList.add('gxo');
        setTimeout(() => { try { m.remove(); } catch (_) {} try { lb && lb.remove(); } catch (_) {} }, 1150);
      } catch (_) { try { m && m.remove(); } catch (_) {} try { lb && lb.remove(); } catch (_) {} }
    },
    /* radar ping on the map floor + arrow pops in */
    inM(m) {
      try {
        const L = ml(), map = mapOf(m), el = m && m.getElement();
        if (!L || !map || !el || document.hidden) return;
        el.classList.remove('gxi'); void el.offsetWidth; el.classList.add('gxi');
        setTimeout(() => el.classList.remove('gxi'), 900);
        const r = document.createElement('div'); r.className = 'gxr'; r.innerHTML = '<b></b><i></i><i></i><i></i>';
        const rm = new L.Marker({ element: r, anchor: 'center', pitchAlignment: 'map', rotationAlignment: 'map' }).setLngLat(m.getLngLat()).addTo(map);
        setTimeout(() => { try { rm.remove(); } catch (_) {} }, 1300);
      } catch (_) {}
    }
  };
  void G;
})();

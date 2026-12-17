/* Pitlean: which side of the road traffic drives on, by country (Ali 18:38Z Dec 17: "check which side of the road is
   correct in the country and stick the gps cursor history on that side of the road").
   data/lht.json = the left-hand traffic countries (UK, Ireland, India, Pakistan, Japan, Australia, South Africa, ...),
   simplified outlines from Natural Earth (public domain). Everywhere else drives on the right.
   PLDRV.side(lat,lng) -> 1 = drive on the right, -1 = drive on the left. Loads the outlines on first use (riding only);
   until then it answers 1 (right), like the Gulf. */
(function () {
  'use strict';
  let P = null, busy = 0;
  const memo = new Map();
  function load() {
    if (P || busy) return; busy = 1;
    fetch('data/lht.json?v=1', { cache: 'default' }).then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(j => { P = (j.p || []).map(o => ({ b: o.b, r: Float64Array.from(o.r) })); memo.clear(); })
      .catch(() => { busy = 0; });
  }
  function inside(r, x, y) {
    let c = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function side(lat, lng) {
    if (!P) { load(); return 1; }
    const k = Math.round(lat * 200) * 1000000 + Math.round(lng * 200);   // ~500 m cells
    let s = memo.get(k);
    if (s !== undefined) return s;
    s = 1;
    for (const o of P) { const b = o.b; if (lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]) continue; if (inside(o.r, lng, lat)) { s = -1; break; } }
    if (memo.size > 4000) memo.clear();
    memo.set(k, s); return s;
  }
  window.PLDRV = { side, load };
})();

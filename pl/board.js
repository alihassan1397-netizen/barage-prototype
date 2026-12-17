/* Pitlean leaderboard: every account, ranked on the server (rpc leaderboard), top 100 shown.
   Your own row sticks to the top or bottom of the screen while it's out of view, moves with the list
   once the list reaches it, and a tap on it while it's stuck jumps the list to your spot.
   No speed rankings (Ali's rule): Total km, This week, Rides, Max lean. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LIMIT = 100;
  const M = { km: ['Total km', v => fmtN(v) + ' km'], wk: ['This week', v => fmtN(v) + ' km'], rides: ['Rides', v => fmtN(v)], lean: ['Max lean', v => Math.round(v) + '°'] };
  const fmtN = v => Math.round(+v || 0).toLocaleString();
  let metric = 'km', scope = 'all', cache = {}, loading = {}, rerender = null;

  const css = `
  h2.lbh{display:block;text-align:center;font-size:30px;letter-spacing:.06em;margin:28px 0 12px}
  h2.lbh::after,h2.lbh::before{display:none}
  .plb .seg{flex:1 1 auto}
  .plb .lbl{margin-top:10px}
  .plb .lbme{background:#2a1215!important;position:sticky;top:calc(env(safe-area-inset-top,0px) + 8px);bottom:var(--lbB,84px);z-index:6;box-shadow:0 6px 22px rgba(0,0,0,.55)}
  .plb .lbgap{text-align:center;color:var(--mut);letter-spacing:.3em;padding:6px 0}
  .plb .lbmk{height:0}
  .plb .lbld{padding:26px 0;text-align:center;color:var(--mut)}`;
  { const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).append(st); }

  async function fetchBoard(m) {
    const c = sb(); if (loading[m]) return;
    if (!c) { const S = X().S, R = X().RIDERS || [], me = typeof meRow === 'function' ? meRow() : null; if (!S) return;
      const rows = R.filter(r => !(typeof isBlk === 'function' && isBlk(r.id))).map(r => ({ id: r.id, username: r.handle, pub: { name: r.name, avatar: r.avatar }, val: +r[m] || 0 }));
      if (me) rows.push({ id: 'me', username: S.me.handle, pub: {}, val: +me[m] || 0, is_me: true });
      rows.sort((a, b) => b.val - a.val).forEach((r, i) => r.rnk = i + 1); cache[m] = { t: Date.now(), rows }; return; }
    loading[m] = true;
    try {
      const { data, error } = await c.rpc('leaderboard', { metric: m, lim: LIMIT });
      if (!error) { cache[m] = { t: Date.now(), rows: data || [] }; if (rerender) rerender(); }
    } catch (_) {}
    loading[m] = false;
  }
  function avatarFor(row) {
    const p = row.pub || {}, isMe = row.is_me;
    if (isMe) return { me: 1, name: X().S && X().S.me ? X().S.me.name : row.username };
    const r = X().RIDERS && X().RIDERS.find(x => x.id === row.id);
    return r || { id: row.id, name: p.name || row.username, avatar: (window.PLS && PLS.isMedia(p.avatar)) ? p.avatar : 'avatar/default.webp' };
  }
  function rowHTML(row, rank, extraCls) {
    const p = row.pub || {}, bikes = Array.isArray(p.bikes) ? p.bikes : [];
    const name = row.is_me ? ((X().S && X().S.me && X().S.me.name) || row.username) : (p.name || row.username);
    /* Ali's mockup 16 Dec: "01" italic rank, photo, name (· you), value on the right */
    return `<button class="lbr${row.is_me ? ' me lbme' : ''}${extraCls || ''}" data-u="${row.is_me ? 'me' : esc(row.id)}" type="button"><span class="lrk">${rank == null ? '–' : String(rank).padStart(2, '0')}</span>${typeof avOf === 'function' ? avOf(avatarFor(row)) : ''}<b class="lnm">${esc(name)}${row.is_me ? ' · you' : ''}</b><span class="lvl2">${M[metric][1](row.val)}</span></button>`;
  }
  function friendsRows() {
    const S = X().S, R = X().RIDERS || [], me = uid(); if (!S) return [];
    const fr = S.me.friends || {}, meRowL = typeof meRow === 'function' ? meRow() : null;
    const rows = R.filter(r => fr[r.id] === 'friend' && !(typeof isBlk === 'function' && isBlk(r.id))).map(r => ({ id: r.id, username: r.handle, pub: { name: r.name, bikes: r.bikes, avatar: r.avatar }, val: +r[metric] || 0, is_me: false }));
    if (meRowL) rows.push({ id: me, username: S.me.handle, pub: { bikes: meRowL.bikes }, val: +meRowL[metric] || 0, is_me: true });
    return rows.sort((a, b) => b.val - a.val);
  }
  /* Ali 11:39Z Dec 17: the four boards sit side by side and follow the finger (pfPager in index.html) */
  function html() {
    const seg = `<div class="utabs">${Object.entries(M).map(([id, m]) => `<button class="${metric === id ? 'on' : ''}" data-m="${id}" type="button">${m[0]}</button>`).join('')}</div><div class="b2row"><button class="btn${scope === 'all' ? ' wh' : ''}" data-s="all" type="button">Everyone</button><button class="btn${scope === 'follow' ? ' wh' : ''}" data-s="follow" type="button">Friends</button></div>`;
    if (!window.pfPanes) return `<div class="plb">${seg}${pane(metric)}</div>`;
    return `<div class="plb">${seg}<div class="lbpg">${pfPanes(Object.keys(M), metric, pane)}</div></div>`;
  }
  function pane(m) { const keep = metric; metric = m; try { return paneHTML(); } finally { metric = keep; } }
  function paneHTML() {
    let list;
    if (scope === 'follow') {
      const rows = friendsRows(); let rank = 0, prev = null;
      list = rows.length > 1 ? rows.map((r, i) => { if (r.val !== prev) { rank = i + 1; prev = r.val; } return (r.is_me ? '<div class="lbmk"></div>' : '') + rowHTML(r, rank); }).join('') : '<div class="lbld">Add friends to see how you compare.</div>';
    } else {
      const c = cache[metric];
      if (!c || Date.now() - c.t > 60000) fetchBoard(metric);
      const c2 = cache[metric]; if (!c && c2) return paneHTML();
      if (!c) list = '<div class="lbld">Loading the leaderboard…</div>';
      else {
        /* Pitlean Pro (Ali 07:54Z Dec 16): everyone sees the board, only the fam is ranked. A rider who isn't Pro comes back
           with pro:false and no rank; they get a "Join" note and their own row below the ranked list, marked not featured. */
        const me = c.rows.find(r => r.is_me), meFree = !!(me && me.pro === false);
        const ranked = c.rows.filter(r => !(meFree && r === me));
        const top = ranked.filter((r, i) => i < LIMIT || !r.is_me), meIn = me && top.includes(me);
        list = top.slice(0, LIMIT).map(r => (r.is_me ? '<div class="lbmk"></div>' : '') + rowHTML(r, r.rnk)).join('');
        if (me && !meIn) list += `<div class="lbgap"${meFree ? ' style="letter-spacing:0;font-size:13px"' : ''}>${meFree ? 'Not featured' : '• • •'}</div><div class="lbmk"></div>` + rowHTML(me, meFree ? null : me.rnk);
        if (!ranked.length) list = meFree ? '<div class="lbld">Nobody is featured yet. Be the first from the Pitlean fam.</div>' + list : '<div class="lbld">No riders yet.</div>';
        if (meFree && window.PRO) list = PRO.boardNote() + list;
      }
    }
    const cap = { km: 'Distance ridden', wk: 'Distance this week', rides: 'Rides recorded', lean: 'Max lean' }[metric];
    const foot = { km: 'Distances', wk: 'Weekly distances', rides: 'Ride counts', lean: 'Lean angles' }[metric];
    return `<div class="ucard lbcard"><span class="cap">${cap}</span><div class="lb lbl">${list}</div></div><p class="lbft">${foot} reflect the selected leaderboard filter.</p>`;
  }
  function wire(el, rr) {
    /* never redraw under a finger that is sliding the boards: try again once it lets go */
    rerender = () => { if (!el.isConnected) return; if (el.classList.contains('pfdrag') || el.classList.contains('pfmv')) { clearTimeout(rerender.t); rerender.t = setTimeout(() => rerender && rerender(), 450); return; } el.innerHTML = html(); wire(el, rr); };
    /* stick above the tab bar and the RIDE button, whichever is higher */
    let topMost = innerHeight; ['.dock', '#recBtn'].forEach(q => { const d = document.querySelector(q); if (d) { const r = d.getBoundingClientRect(); if (r.height && r.top > innerHeight * .5) topMost = Math.min(topMost, r.top); } });
    el.style.setProperty('--lbB', Math.round(innerHeight - topMost + 8) + 'px');
    if (window.PRO) PRO.wire(el);
    const row = el.querySelector('.plb>.utabs'), bd = el.querySelector('.lbpg');
    if (row && bd && window.pfPager) pfPager(el, { row, body: bd, attr: 'm', keys: Object.keys(M), cur: metric, onSet: k => { metric = k; const c = cache[k]; if (!c || Date.now() - c.t > 60000) fetchBoard(k); } });
    else el.querySelectorAll('[data-m]').forEach(x => x.onclick = () => { metric = x.dataset.m; rerender(); });
    el.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { scope = x.dataset.s; rerender(); });
    el.querySelectorAll('[data-u]').forEach(x => x.onclick = () => {
      if (x.classList.contains('lbme')) {
        const mk = x.previousElementSibling, a = x.getBoundingClientRect(), b = mk && mk.classList.contains('lbmk') ? mk.getBoundingClientRect() : null;
        const cs = getComputedStyle(x), topLim = parseFloat(cs.top) || 0, botLim = innerHeight - (parseFloat(cs.bottom) || 0);
        if (b && (b.bottom < topLim - 1 || b.bottom + a.height > botLim + 12)) { /* stuck to the top or bottom: jump the list to your spot */
          window.scrollTo({ top: window.scrollY + b.top - innerHeight / 2 + a.height / 2, behavior: 'smooth' }); return;
        }
      }
      const u = x.dataset.u; if (u === 'me') { if (typeof go === 'function') go('riders'); return; }
      if (typeof riderSheet === 'function' && X().RIDERS && X().RIDERS.some(r => r.id === u)) riderSheet(u);
      else if (window.PLC) PLC.refreshRiders().then(() => { if (X().RIDERS.some(r => r.id === u)) riderSheet(u); });
    });
  }
  window.PLB = { html, wire, refresh: () => { cache = {}; rerender && rerender(); } };
})();

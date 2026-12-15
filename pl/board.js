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
    const c = sb(); if (!c || loading[m]) return; loading[m] = true;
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
    return `<button class="li${row.is_me ? ' me lbme' : ''}${extraCls || ''}" data-u="${row.is_me ? 'me' : esc(row.id)}" type="button"><span class="rank">${rank}</span>${typeof avOf === 'function' ? avOf(avatarFor(row)) : ''}<div class="sp"><div class="t">${esc(name)}${row.is_me ? ' (you)' : ''}</div><div class="s">${esc(bikes[0] || '@' + row.username)}${bikes.length > 1 ? ' +' + (bikes.length - 1) : ''}</div></div><div class="r">${M[metric][1](row.val)}</div></button>`;
  }
  function friendsRows() {
    const S = X().S, R = X().RIDERS || [], me = uid(); if (!S) return [];
    const fr = S.me.friends || {}, meRowL = typeof meRow === 'function' ? meRow() : null;
    const rows = R.filter(r => fr[r.id] === 'friend' && !(typeof isBlk === 'function' && isBlk(r.id))).map(r => ({ id: r.id, username: r.handle, pub: { name: r.name, bikes: r.bikes, avatar: r.avatar }, val: +r[metric] || 0, is_me: false }));
    if (meRowL) rows.push({ id: me, username: S.me.handle, pub: { bikes: meRowL.bikes }, val: +meRowL[metric] || 0, is_me: true });
    return rows.sort((a, b) => b.val - a.val);
  }
  function html() {
    let list;
    const seg = `<div class="row" style="flex-wrap:wrap;gap:8px"><div class="seg">${Object.entries(M).map(([id, m]) => `<button class="${metric === id ? 'on' : ''}" data-m="${id}" type="button">${m[0]}</button>`).join('')}</div><div class="seg"><button class="${scope === 'all' ? 'on' : ''}" data-s="all" type="button">Everyone</button><button class="${scope === 'follow' ? 'on' : ''}" data-s="follow" type="button">Friends</button></div></div>`;
    if (scope === 'follow') {
      const rows = friendsRows(); let rank = 0, prev = null;
      list = rows.length > 1 ? rows.map((r, i) => { if (r.val !== prev) { rank = i + 1; prev = r.val; } return (r.is_me ? '<div class="lbmk"></div>' : '') + rowHTML(r, rank); }).join('') : '<div class="empty">Add friends to see how you compare.</div>';
    } else {
      const c = cache[metric];
      if (!c || Date.now() - c.t > 60000) fetchBoard(metric);
      if (!c) list = '<div class="lbld">Loading the leaderboard…</div>';
      else {
        const top = c.rows.filter((r, i) => i < LIMIT || !r.is_me), me = c.rows.find(r => r.is_me), meIn = me && top.includes(me);
        list = top.slice(0, LIMIT).map(r => (r.is_me ? '<div class="lbmk"></div>' : '') + rowHTML(r, r.rnk)).join('');
        if (me && !meIn) list += `<div class="lbgap">• • •</div><div class="lbmk"></div>` + rowHTML(me, me.rnk);
        if (!c.rows.length) list = '<div class="empty">No riders yet.</div>';
      }
    }
    return `<div class="plb">${seg}<div class="list lb lbl">${list}</div><p class="note">Everyone with a Pitlean account, ranked by the stats their app shares. Top ${LIMIT} shown; your spot always stays in reach.</p></div>`;
  }
  function wire(el, rr) {
    rerender = () => { if (el.isConnected) { el.innerHTML = html(); wire(el, rr); } };
    /* stick above the tab bar and the RIDE button, whichever is higher */
    let topMost = innerHeight; ['.dock', '#recBtn'].forEach(q => { const d = document.querySelector(q); if (d) { const r = d.getBoundingClientRect(); if (r.height && r.top > innerHeight * .5) topMost = Math.min(topMost, r.top); } });
    el.style.setProperty('--lbB', Math.round(innerHeight - topMost + 8) + 'px');
    el.querySelectorAll('[data-m]').forEach(x => x.onclick = () => { metric = x.dataset.m; rerender(); });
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

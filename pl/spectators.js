/* Pitlean spectators (Ali 07:57Z + 08:00Z Dec 16).
   People signed in on a computer can't ride, can't hide and are never placed on the map. They are "spectators":
   floating eyes. The Live map shows a Spectators button with how many are watching right now; tapping it lists them
   (green dot = online) with Message and View profile.
   Presence only (Supabase Realtime channel "spectators", keyed by user id): no table, nothing stored. Blocks hide both ways. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ua = navigator.userAgent || '';
  const desk = () => !!(window.PL && PL.canRide && !PL.canRide()) && !/PitleanApp/.test(ua);
  if (desk()) document.documentElement.classList.add('pl-spec');

  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2"/></svg>';
  const css = `
  html.pl-spec .lgvb,html.pl-spec .lvgv,html.pl-spec #lrPb,html.pl-spec #lrSp,html.pl-spec .plwarn,html.pl-spec .gvb{display:none!important}
  .rb.plsp{position:relative}
  .rb.plsp .plsn{position:absolute;top:-5px;right:-5px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#e8304a;color:#fff;font:700 11.5px/20px "Inter",system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #0b0b0d}
  .rb.plsp.none .plsn{background:#3a3a40}
  .rb.plsp svg{animation:plspF 3.2s ease-in-out infinite}
  @keyframes plspF{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.5px)}}
  .plspf{position:absolute;right:76px;top:0;pointer-events:none;width:0;height:0}
  .plspf i{position:absolute;right:0;width:22px;height:22px;border-radius:50%;background:rgba(26,26,30,.85);border:1px solid rgba(255,255,255,.12);display:grid;place-items:center;color:#fff;opacity:0;animation:plspU 4.2s ease-in-out infinite}
  .plspf i svg{width:13px;height:13px}
  @keyframes plspU{0%{opacity:0;transform:translate(0,30px) scale(.6)}15%{opacity:1}70%{opacity:.9}100%{opacity:0;transform:translate(-14px,-40px) scale(1)}}
  .plspl{display:flex;flex-direction:column;gap:2px;margin-top:6px}
  .plspr{display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(255,255,255,.06)}
  .plspr .av{position:relative;width:46px;height:46px;flex:none}
  .plspr .av img{width:46px;height:46px;border-radius:50%;object-fit:cover;background:#222}
  .plspr .av i{position:absolute;right:0;bottom:0;width:13px;height:13px;border-radius:50%;background:#3ad46a;box-shadow:0 0 0 2.5px #1a1a1e}
  .plspr .nm{flex:1;min-width:0}.plspr .nm b{display:block;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.plspr .nm span{color:var(--mut,#9a9aa2);font-size:13px}
  .plspr .bt{display:flex;gap:6px}
  .plsph{display:flex;align-items:center;gap:10px;margin:0 0 4px}.plsph h3{text-transform:none!important;letter-spacing:-.02em!important;font-size:22px!important}.plsph svg{width:24px;height:24px}
  .plspe{color:var(--mut,#9a9aa2);padding:26px 4px;text-align:center}
  .plweb{position:fixed;left:22px;bottom:24px;z-index:40;display:flex;align-items:center;gap:8px;height:42px;padding:0 17px 0 12px;border-radius:999px;background:#28282d;color:#fff;font:600 14px "Inter",system-ui,sans-serif;text-decoration:none}
  .plweb:hover{background:#323238}.plweb svg{width:17px;height:17px}
  .plspme{margin:10px 0 0;padding:12px 14px;border-radius:16px;background:rgba(255,255,255,.05);color:#c9c9cf;font-size:14px}`;
  { const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).append(st); }

  let ch = null, ids = [], started = false, tracked = false;
  const blocked = id => { try { return typeof isBlk === 'function' && isBlk(id); } catch (_) { return false; } };
  const rider = id => (X().RIDERS || []).find(r => r.id === id);
  function list() { return ids.filter(id => !blocked(id)); }

  function connect() {
    const c = sb(), me = uid(); if (!c || !me || ch) return;
    const C = c.channel('spectators', { config: { presence: { key: me } } }); ch = C;
    C.on('presence', { event: 'sync' }, () => {
      ids = Object.keys(C.presenceState());
      if (ids.some(id => id !== me && !rider(id)) && window.PLC) PLC.refreshRiders().then(paint, paint);
      paint();
    }).subscribe(st => {
      if (st === 'SUBSCRIBED') { tracked = false; track(); }
      else if ((st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') && ch === C) { ch = null; try { c.removeChannel(C); } catch (_) {} setTimeout(connect, 4000); }
    });
  }
  /* computers always show as a spectator while the page is open (no hiding) */
  function track() {
    if (!ch || !desk()) return;
    if (!tracked) { tracked = true; ch.track({ at: Date.now() }).catch(() => { tracked = false; }); }
  }

  /* the Spectators button in the Live map's right rail (the view re-renders, so it is put back when missing) */
  function paint() {
    const rail = document.querySelector('#v-live .lrail'); if (!rail) return;
    let b = rail.querySelector('#lrSpec');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'rb plsp'; b.id = 'lrSpec';
      b.innerHTML = EYE + '<small>Spectators</small><span class="plsn">0</span><span class="plspf"></span>';
      b.onclick = e => { e.stopPropagation(); openList(); };
      b.setAttribute('data-keep-pop', '');
      rail.appendChild(b);
    }
    const L = list(), n = L.length;
    b.querySelector('.plsn').textContent = n > 99 ? '99+' : String(n);
    b.classList.toggle('none', !n);
    b.setAttribute('aria-label', n === 1 ? '1 spectator watching' : n + ' spectators watching');
    /* floating eyes: one per spectator (up to 4) drifting up beside the button */
    const f = b.querySelector('.plspf'), want = Math.min(4, n);
    if (f.childElementCount !== want) f.innerHTML = Array.from({ length: want }, (_, i) => `<i style="animation-delay:${(i * 1.05).toFixed(2)}s;top:${-4 + i * 3}px">${EYE}</i>`).join('');
  }

  function openList() {
    if (typeof sheet !== 'function') return;
    const me = uid(), L = list();
    const S = X(), img = r => (r && S.safeImg && S.safeImg(r.avatar)) || S.DEFAV || '';
    const rows = L.map(id => {
      const mine = id === me, r = rider(id) || (mine && PL.user && PL.user.username ? { handle: PL.user.username, avatar: X().S && X().S.me && X().S.me.avatar } : null);
      const name = r ? (r.name || '@' + r.handle) : 'Pitlean rider', h = r && r.handle ? '@' + r.handle + ' · ' : '';
      return `<div class="plspr"><span class="av"><img src="${esc(img(r))}" alt=""><i title="Online"></i></span><span class="nm"><b>${esc(name)}${mine ? ' (you)' : ''}</b><span>${esc(h)}watching now</span></span>${mine ? '' : `<span class="bt"><button class="btn sm" type="button" data-spm="${esc(id)}">Message</button><button class="btn sm" type="button" data-spp="${esc(id)}">View profile</button></span>`}</div>`;
    }).join('');
    const html = `<div class="plsph">${EYE}<h3 style="margin:0">Spectators</h3></div><div class="mut small">${L.length === 1 ? '1 person is' : L.length + ' people are'} watching the live map from a computer.</div>
      ${L.length ? `<div class="plspl">${rows}</div>` : '<div class="plspe">Nobody is watching right now.</div>'}
      ${desk() ? '<div class="plspme">You\'re watching from a computer, so riders see you here as a spectator. Riding and Ghost mode are on the phone app.</div>' : ''}`;
    sheet(html, el => {
      el.querySelectorAll('[data-spm]').forEach(x => x.onclick = () => { const id = x.dataset.spm; closeSheet(); setTimeout(() => { try { dmOpen(id); } catch (_) {} }, 80); });
      el.querySelectorAll('[data-spp]').forEach(x => x.onclick = () => { const id = x.dataset.spp; closeSheet(); setTimeout(() => { try { riderSheet(id); } catch (_) {} }, 80); });
    });
  }

  function start() {
    if (started || !sb() || !uid()) return; started = true;
    connect();
    setInterval(() => { paint(); track(); }, 1000);
    if (desk() && !document.querySelector('.plweb')) { const a = document.createElement('a'); a.className = 'plweb'; a.href = '/'; a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>Pitlean.com'; a.onclick = () => { try { sessionStorage.setItem('pl:site:open', '1'); } catch (_) {} }; document.body.appendChild(a); }
    /* computers never share a map position: clear any row left from before this rule */
    if (desk()) { try { sb().from('live_pos').delete().eq('user_id', uid()).then(() => {}, () => {}); } catch (_) {} }
  }
  window.PLSpec = { start, list, open: openList, desk };
})();

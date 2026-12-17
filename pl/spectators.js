/* Pitlean spectators (Ali 07:57Z + 08:00Z Dec 16).
   People signed in on a computer can't ride, can't hide and are never placed on the map. They are "spectators":
   Ali 08:33-08:51Z: the Live map shows two pills stacked on the left under the search bar: green "N watching" on top,
   red "N riding" below. When someone joins, that pill widens to "@name started watching/riding", then settles back.
   Tapping a pill lists the people (green dot = online) with Message and View profile.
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
  .plpills{position:absolute;left:12px;top:calc(env(safe-area-inset-top) + 70px);z-index:3;display:flex;flex-direction:column;align-items:flex-start;gap:8px;max-width:calc(100% - 100px);pointer-events:none}
  .plpill{pointer-events:auto;height:36px;max-width:100%;border-radius:18px;background:rgba(14,14,17,.88);border:0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07),0 6px 18px rgba(0,0,0,.3);display:flex;align-items:center;gap:8px;padding:0 14px;color:#fff;font:600 13px "Inter",system-ui,sans-serif;white-space:nowrap;cursor:pointer;overflow:hidden;transition:background .2s,opacity .4s ease,height .45s cubic-bezier(.22,1,.36,1),margin .45s cubic-bezier(.22,1,.36,1),transform .45s cubic-bezier(.22,1,.36,1)}
  .plpill:active{transform:scale(.97)}
  .plpill .ld{width:8px;height:8px;border-radius:50%;flex:none;animation:plLd 1.8s infinite}
  .plpill.pw .ld{background:#3ad46a;--c:58,212,106}.plpill.pr .ld{background:#e8304a;--c:232,48,74}
  @keyframes plLd{0%{box-shadow:0 0 0 0 rgba(var(--c),.6)}70%,100%{box-shadow:0 0 0 7px rgba(var(--c),0)}}
  .plpill .msg{display:inline-block;overflow:hidden;text-overflow:ellipsis;transition:opacity .28s,transform .28s}
  .plpill .msg.out{opacity:0;transform:translateY(-6px)}
  .plpill.zero{opacity:0;height:0;margin-top:-8px;transform:translateX(-14px) scale(.9);pointer-events:none}
  .plpill.zero:first-child{margin-top:0;margin-bottom:-8px}
  #lvMap .top5:not(.mini){transition:top .45s cubic-bezier(.22,1,.36,1),width .22s,padding .22s,transform .34s cubic-bezier(.22,1,.36,1),opacity .28s!important}
  #lvMap.pills1 .top5:not(.mini){top:calc(env(safe-area-inset-top) + 116px)!important}
  #lvMap.pills2 .top5:not(.mini){top:calc(env(safe-area-inset-top) + 162px)!important}
  .plpill.pt svg{width:15px;height:15px;color:#e8304a;flex:none}.plpill.pt s{text-decoration:none;color:#8e8e96;font-size:15px;margin-left:-2px}
  #lvMap .t5pull{display:none!important}
  #lvMap .plpills{transition:transform .45s cubic-bezier(.22,1,.36,1)}
  #lvMap .top5:not(.mini){transform-origin:0 0}
  #lvMap .top5.away:not(.mini){transform:scale(.3)!important;opacity:0}
  .lvintro .plpills{opacity:0!important;pointer-events:none!important}
  .lvintro-out .plpills{animation:lviIn .4s cubic-bezier(.22,1,.36,1) both}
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

  /* real riders on the Live map right now (no demo traffic, no you) */
  function riding() {
    try { return (typeof liveRiders === 'function' ? liveRiders() : []).filter(r => !r.me && !r.demo && !blocked(r.id)); } catch (_) { return []; }
  }
  const handleOf = id => { const r = rider(id); return r && r.handle ? r.handle : ''; };
  /* the two pills (the Live view re-renders, so they are put back when missing) */
  const seen = { w: null, r: null }, T = {};
  function paint() {
    const map = document.querySelector('#v-live #lvMap'); if (!map) return;
    let box = map.querySelector('.plpills');
    if (!box) {
      box = document.createElement('div'); box.className = 'plpills'; box.setAttribute('data-keep-pop', '');
      box.innerHTML = '<button type="button" class="plpill pt zero" data-k="t" aria-label="Show today\'s top 5"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/></svg><span class="msg">Top 5</span><s>›</s></button><button type="button" class="plpill pw" data-k="w"><i class="ld"></i><span class="msg"></span></button><button type="button" class="plpill pr" data-k="r"><i class="ld"></i><span class="msg"></span></button>';
      box.querySelector('.pw').onclick = e => { e.stopPropagation(); openList(); };
      box.querySelector('.pr').onclick = e => { e.stopPropagation(); openRiders(); };
      /* Ali 09:33Z: the tucked-away Top 5 is a pill at the top of this stack (it uses the old pull tab's handler) */
      box.querySelector('.pt').onclick = e => { e.stopPropagation(); const t = map.querySelector('#t5pull'); t && t.click(); requestAnimationFrame(paint); };
      map.appendChild(box);
      requestAnimationFrame(() => paint());
      box.querySelectorAll('.plpill').forEach(p => { p._lbl = ''; });
    }
    const W = list(), R = riding(), me = uid(), t5 = map.querySelector('#top5');
    box.querySelector('.pt').classList.toggle('zero', !(t5 && t5.classList.contains('away')));
    pill(box.querySelector('.pw'), 'w', W, W.filter(id => id !== me).map(id => [id, handleOf(id)]));
    pill(box.querySelector('.pr'), 'r', R.map(r => r.id), R.map(r => [r.id, r.h || handleOf(r.id)]));
    /* Ali 08:51Z: a pill with nobody in it fades away; the Top 5 card moves up into the space */
    const shown = (W.length ? 1 : 0) + (R.length ? 1 : 0);
    map.classList.toggle('pills1', shown === 1); map.classList.toggle('pills2', shown === 2);
    place(map, box, shown);
  }
  /* Ali 09:08Z (overlap on the phone): measure instead of guessing. The pills sit 10px under the search bar and
     the Top 5 card sits 10px under the last visible pill, whatever the safe area or bar height is. */
  function place(map, box, shown) {
    const mr = map.getBoundingClientRect(), bar = map.querySelector('.lvtop');
    if (bar) { const br = bar.getBoundingClientRect(); if (br.height) box.style.setProperty('top', Math.round(br.bottom - mr.top + 10) + 'px', 'important'); }
    const t5 = map.querySelector('#top5'); if (!t5) return;
    if (!t5._plObs && window.MutationObserver) { t5._plObs = new MutationObserver(() => paint()); t5._plObs.observe(t5, { attributes: true, attributeFilter: ['class'] }); }
    if (t5.classList.contains('mini')) { t5.style.removeProperty('top'); return; }
    /* Ali 10:16Z Dec 17: the Top 5 card opens right where its pill sits (top of the stack) and pushes the
       watching / riding pills down under it; tucked away, it shrinks back into that pill */
    const top0 = parseFloat(box.style.getPropertyValue('top')) || (box.getBoundingClientRect().top - mr.top);
    t5.style.setProperty('top', Math.round(top0) + 'px', 'important');
    const open = !t5.classList.contains('away');
    box.style.setProperty('transform', open ? 'translateY(' + Math.round(t5.offsetHeight + 10) + 'px)' : 'none');
  }
  function pill(p, k, idsNow, named) {
    const n = idsNow.length, word = k === 'w' ? 'watching' : 'riding', lbl = n + ' ' + word, msg = p.querySelector('.msg');
    p.classList.toggle('zero', !n);
    p.setAttribute('aria-label', k === 'w' ? (n === 1 ? '1 spectator watching' : n + ' spectators watching') : (n === 1 ? '1 rider riding now' : n + ' riders riding now'));
    const prev = seen[k]; seen[k] = new Set(idsNow);
    /* no announcements while the map is still filling in (first 5 s after the pills appear) */
    const fresh = prev && Date.now() - (p._t0 || (p._t0 = Date.now())) > 5000 ? named.filter(([id, h]) => h && !prev.has(id)) : [];
    const swap = t => { msg.classList.add('out'); setTimeout(() => { msg.textContent = t; msg.classList.remove('out'); }, 280); };
    if (fresh.length) {
      clearTimeout(T[k]); p._busy = true;
      swap('@' + fresh[fresh.length - 1][1] + (k === 'w' ? ' started watching' : ' started riding'));
      T[k] = setTimeout(() => { p._busy = false; p._lbl = lbl; swap(p._lbl); }, 2600);
      p._lbl = lbl; return;
    }
    if (p._busy) { p._lbl = lbl; return; }
    if (p._lbl !== lbl || !msg.textContent) { p._lbl = lbl; msg.textContent = lbl; }
  }

  function openRiders() {
    if (typeof sheet !== 'function') return;
    const R = riding(), S = X(), img = r => window.avFor(r);
    const rows = R.map(l => {
      const r = rider(l.id) || { handle: l.h }, name = r.name || '@' + (r.handle || l.h || 'rider');
      return `<div class="plspr"><span class="av"><img src="${esc(img(r))}" alt=""><i title="Riding" style="background:#e8304a"></i></span><span class="nm"><b>${esc(name)}</b><span>${r.handle ? '@' + esc(r.handle) + ' · ' : ''}riding now</span></span><span class="bt"><button class="btn sm" type="button" data-spmap="${esc(l.id)}">Map</button><button class="btn sm" type="button" data-spm="${esc(l.id)}">Message</button><button class="btn sm" type="button" data-spp="${esc(l.id)}">Profile</button></span></div>`;
    }).join('');
    const html = `<div class="plsph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17h4l3-6h4l1 6M10 11h3M15 7h3l2 4"/></svg><h3 style="margin:0">Riding now</h3></div><div class="mut small">${R.length === 1 ? '1 rider is' : R.length + ' riders are'} on the live map right now.</div>
      ${R.length ? `<div class="plspl">${rows}</div>` : '<div class="plspe">Nobody is riding right now.</div>'}`;
    sheet(html, el => wire(el));
  }
  function wire(el) {
    el.querySelectorAll('[data-spm]').forEach(x => x.onclick = () => { const id = x.dataset.spm; closeSheet(); setTimeout(() => { try { dmOpen(id); } catch (_) {} }, 80); });
    el.querySelectorAll('[data-spp]').forEach(x => x.onclick = () => { const id = x.dataset.spp; closeSheet(); setTimeout(() => { try { riderSheet(id); } catch (_) {} }, 80); });
    el.querySelectorAll('[data-spmap]').forEach(x => x.onclick = () => { const id = x.dataset.spmap; closeSheet(); setTimeout(() => { try { riderPop(id); } catch (_) {} }, 120); });
  }

  function openList() {
    if (typeof sheet !== 'function') return;
    const me = uid(), L = list();
    const S = X(), img = r => window.avFor(r);
    const rows = L.map(id => {
      const mine = id === me, r = rider(id) || (mine && PL.user && PL.user.username ? { handle: PL.user.username, avatar: X().S && X().S.me && X().S.me.avatar } : null);
      const name = r ? (r.name || '@' + r.handle) : 'Pitlean rider', h = r && r.handle ? '@' + r.handle + ' · ' : '';
      return `<div class="plspr"><span class="av"><img src="${esc(img(r))}" alt=""><i title="Online"></i></span><span class="nm"><b>${esc(name)}${mine ? ' (you)' : ''}</b><span>${esc(h)}watching now</span></span>${mine ? '' : `<span class="bt"><button class="btn sm" type="button" data-spm="${esc(id)}">Message</button><button class="btn sm" type="button" data-spp="${esc(id)}">View profile</button></span>`}</div>`;
    }).join('');
    const html = `<div class="plsph">${EYE}<h3 style="margin:0">Watching</h3></div><div class="mut small">${L.length === 1 ? '1 person is' : L.length + ' people are'} watching the live map from a computer.</div>
      ${L.length ? `<div class="plspl">${rows}</div>` : '<div class="plspe">Nobody is watching right now.</div>'}
      ${desk() ? '<div class="plspme">You\'re watching from a computer, so riders see you here as a spectator. Riding and Ghost mode are on the phone app.</div>' : ''}`;
    sheet(html, el => wire(el));
  }

  function start() {
    if (started || !sb() || !uid()) return; started = true;
    connect();
    setInterval(() => { paint(); track(); }, 1000);
    /* Ali 08:28Z: no Pitlean.com pill at the bottom left */
    /* computers never share a map position: clear any row left from before this rule */
    if (desk()) { try { sb().from('live_pos').delete().eq('user_id', uid()).then(() => {}, () => {}); } catch (_) {} }
  }
  window.PLSpec = { start, list, open: openList, desk, paint };
})();

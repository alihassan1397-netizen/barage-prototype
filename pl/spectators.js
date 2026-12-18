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
  /* Ali 14:10Z Dec 17: the Watching / Riding lists are a sleek, calm panel: one card of tidy rows, round icon
     buttons, tap a row for the profile, rows ease in one after another */
  .plsph{display:flex;align-items:center;gap:12px;margin:2px 0 14px}
  .plsph .ic{width:42px;height:42px;border-radius:14px;flex:none;display:grid;place-items:center;background:rgba(var(--c),.14);color:rgb(var(--c))}
  .plsph .ic svg{width:21px;height:21px}
  .plsph .tt{flex:1;min-width:0}
  .plsph h3{margin:0!important;text-transform:none!important;letter-spacing:-.02em!important;font-size:21px!important;line-height:1.15}
  .plsph .tt span{display:block;color:var(--mut,#9a9aa2);font-size:13px;margin-top:2px}
  .plsph .ct{display:flex;align-items:center;gap:7px;height:28px;padding:0 11px;border-radius:14px;background:rgba(var(--c),.12);color:rgb(var(--c));font:700 13px "Inter",system-ui,sans-serif;flex:none}
  .plsph .ct i{width:7px;height:7px;border-radius:50%;background:rgb(var(--c));animation:plLd 1.8s infinite}
  .plsp-w{--c:58,212,106}.plsp-r{--c:232,48,74}
  .plspl{border-radius:20px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.05);overflow:hidden}
  .plspr{position:relative;display:flex;align-items:center;gap:12px;padding:10px 10px 10px 12px;min-height:64px;cursor:pointer;transition:background .18s;animation:plRow .42s cubic-bezier(.22,1,.36,1) both;animation-delay:calc(var(--i,0) * 45ms)}
  .plspr+.plspr::before{content:"";position:absolute;left:68px;right:0;top:0;height:1px;background:rgba(255,255,255,.06)}
  .plspr:hover{background:rgba(255,255,255,.035)}.plspr:active{background:rgba(255,255,255,.06)}
  .plspr.me{cursor:default}.plspr.me:hover,.plspr.me:active{background:none}
  @keyframes plRow{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  .plspr .av{position:relative;width:44px;height:44px;flex:none;display:block;overflow:visible!important;border:0!important;background:none!important;box-shadow:none!important;margin:0!important;border-radius:50%}
  .plspr .av img{width:44px;height:44px;border-radius:50%;object-fit:cover;background:#222;display:block}
  .plspr .av i{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;background:rgb(var(--c,58,212,106));box-shadow:0 0 0 2.5px #1a1a1e}
  .plspr .nm{flex:1;min-width:0;line-height:1.25}
  .plspr .nm b{display:block;font-size:15.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .plspr .nm span{display:block;color:var(--mut,#9a9aa2);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
  .plspr .bt{display:flex;align-items:center;gap:6px;flex:none}
  .plspr .ib{width:38px;height:38px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:rgba(255,255,255,.07);color:#fff;cursor:pointer;transition:background .18s,transform .18s}
  .plspr .ib:hover{background:rgba(255,255,255,.13)}.plspr .ib:active{transform:scale(.92)}
  .plspr .ib svg{width:18px;height:18px}
  .plspr .plcv{display:flex;align-items:center;flex:none;color:#5c5c64;margin-left:2px}.plspr .plcv svg{position:static!important;width:16px!important;height:16px!important}
  .plspr .you{height:26px;padding:0 11px;border-radius:13px;display:grid;place-items:center;background:rgba(255,255,255,.08);color:#c9c9cf;font:600 12.5px "Inter",system-ui,sans-serif;flex:none}
  .plspe{display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--mut,#9a9aa2);padding:30px 12px;text-align:center;font-size:14px}
  .plspe svg{width:28px;height:28px;opacity:.5}
  .plspme{display:flex;gap:9px;align-items:flex-start;margin:12px 2px 0;color:#8e8e96;font-size:12.5px;line-height:1.45}
  .plspme svg{width:15px;height:15px;flex:none;margin-top:1px}
  /* Ali 05:03Z Dec 18: tapping a pill no longer opens a side panel; the pill itself grows into a floating card
     right where it sits on the map, and folds back into the pill when closed */
  .plpills.popon{z-index:7}
  .plpop{position:absolute;pointer-events:auto;padding:14px 12px 12px;border-radius:22px;background:rgba(18,18,22,.97);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),0 18px 44px rgba(0,0,0,.5);color:#fff;font:400 14px "Inter",system-ui,sans-serif;white-space:normal;cursor:default;box-sizing:border-box;clip-path:inset(0 0 0 0 round 22px);transition:clip-path .42s cubic-bezier(.22,1,.36,1),opacity .2s}
  .plpop>*{transition:opacity .22s ease .1s}
  .plpop.shut>*{opacity:0;transition-delay:0s}
  .plpop .plsph{margin:0 0 12px;cursor:pointer}
  .plpop .plsph .ic{width:36px;height:36px;border-radius:12px}.plpop .plsph .ic svg{width:18px;height:18px}
  .plpop .plsph h3{font-size:18px!important}.plpop .plsph .tt span{font-size:12.5px}
  .plpop .plspl{max-height:min(52vh,420px);overflow-y:auto;overscroll-behavior:contain}
  .plpop .plspl.still .plspr{animation:none}
  .plpop .plspe{padding:18px 12px}
  .plpill.popsrc{opacity:0!important;pointer-events:none}
  .plweb{position:fixed;left:22px;bottom:24px;z-index:40;display:flex;align-items:center;gap:8px;height:42px;padding:0 17px 0 12px;border-radius:999px;background:#28282d;color:#fff;font:600 14px "Inter",system-ui,sans-serif;text-decoration:none}
  .plweb:hover{background:#323238}.plweb svg{width:17px;height:17px}`;
  { const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).append(st); }

  let ch = null, ids = [], since = {}, started = false, tracked = false;
  const blocked = id => { try { return typeof isBlk === 'function' && isBlk(id); } catch (_) { return false; } };
  const rider = id => (X().RIDERS || []).find(r => r.id === id);
  function list() { return ids.filter(id => !blocked(id)); }

  function connect() {
    const c = sb(), me = uid(); if (!c || !me || ch) return;
    const C = c.channel('spectators', { config: { presence: { key: me } } }); ch = C;
    C.on('presence', { event: 'sync' }, () => {
      const ps = C.presenceState(); ids = Object.keys(ps);
      since = {}; ids.forEach(id => { const t = Math.min(...(ps[id] || []).map(m => +m.at || Infinity)); if (isFinite(t)) since[id] = t; });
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
    refreshPop();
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

  const IC = {
    msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5.1A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    cv: '<span class="plcv"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.1"/></svg>',
    bike: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17h4l3-6h4l1 6M10 11h3M15 7h3l2 4"/></svg>'
  };
  const ago = t => { if (!t) return ''; const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };
  /* one tidy line for the name: the display name, or @handle when the name is just the handle again */
  const title = r => { const h = r && r.handle ? '@' + r.handle : ''; const n = r && r.name ? String(r.name).trim() : ''; return n && n.replace(/^@/, '').toLowerCase() !== String(r.handle || '').toLowerCase() ? n : (h || 'Pitlean rider'); };
  function head(kind, icon, ttl, sub, n) {
    return `<div class="plsph ${kind}"><span class="ic">${icon}</span><span class="tt"><h3>${ttl}</h3><span>${sub}</span></span>${n ? `<span class="ct"><i></i>${n} live</span>` : ''}</div>`;
  }
  function ridersHTML() {
    const R = riding(), img = r => window.avFor(r);
    const rows = R.map((l, i) => {
      const r = rider(l.id) || { handle: l.h }, nm = title(r), sub = (nm.charAt(0) !== '@' && r.handle ? '@' + r.handle + ' · ' : '') + 'riding now';
      return `<div class="plspr" style="--i:${i}" data-spp="${esc(l.id)}"><span class="av"><img src="${esc(img(r))}" alt=""><i></i></span><span class="nm"><b>${esc(nm)}</b><span>${esc(sub)}</span></span><span class="bt"><button class="ib" type="button" data-spmap="${esc(l.id)}" aria-label="Show on map" title="Show on map">${IC.pin}</button><button class="ib" type="button" data-spm="${esc(l.id)}" aria-label="Message" title="Message">${IC.msg}</button></span>${IC.cv}</div>`;
    }).join('');
    const html = head('plsp-r', IC.bike, 'Riding now', 'Riders on the live map', R.length) +
      (R.length ? `<div class="plspl plsp-r">${rows}</div>` : `<div class="plspe">${IC.bike}Nobody is riding right now.</div>`);
    return [html, R.map(r => r.id).join()];
  }
  function wire(el, close) {
    const go = (fn, id, ms) => { (close || closeSheet)(); setTimeout(() => { try { fn(id); } catch (_) {} }, ms); };
    el.querySelectorAll('[data-spm]').forEach(x => x.onclick = e => { e.stopPropagation(); go(dmOpen, x.dataset.spm, 80); });
    el.querySelectorAll('[data-spmap]').forEach(x => x.onclick = e => { e.stopPropagation(); go(riderPop, x.dataset.spmap, 120); });
    el.querySelectorAll('.plspr[data-spp]').forEach(x => x.onclick = () => go(riderSheet, x.dataset.spp, 80));
  }

  function watchHTML() {
    const me = uid(), L = list().slice().sort((a, b) => (a === me) - (b === me) || (since[a] || 0) - (since[b] || 0));
    const img = r => window.avFor(r);
    const rows = L.map((id, i) => {
      const mine = id === me, r = rider(id) || (mine && PL.user && PL.user.username ? { handle: PL.user.username, avatar: X().S && X().S.me && X().S.me.avatar } : null);
      const nm = title(r), t = ago(since[id]);
      const sub = (nm.charAt(0) !== '@' && r && r.handle ? '@' + r.handle + ' · ' : '') + (t === 'just now' ? 'joined just now' : t ? 'watching for ' + t : 'watching now');
      return `<div class="plspr${mine ? ' me' : ''}" style="--i:${i}"${mine ? '' : ` data-spp="${esc(id)}"`}><span class="av"><img src="${esc(img(r))}" alt=""><i></i></span><span class="nm"><b>${esc(nm)}</b><span>${esc(sub)}</span></span>${mine ? '<span class="you">You</span>' : `<span class="bt"><button class="ib" type="button" data-spm="${esc(id)}" aria-label="Message" title="Message">${IC.msg}</button></span>${IC.cv}`}</div>`;
    }).join('');
    const html = head('plsp-w', EYE, 'Watching', 'Spectators on a computer', L.length) +
      (L.length ? `<div class="plspl plsp-w">${rows}</div>` : `<div class="plspe">${EYE}Nobody is watching right now.</div>`) +
      (desk() ? `<div class="plspme">${IC.info}<span>Riders see you here as a spectator. Riding and Ghost mode are on the phone app.</span></div>` : '');
    return [html, L.join()];
  }

  /* the floating card that grows out of a pill (one at a time) */
  let pop = null;
  const BUILD = { w: watchHTML, r: ridersHTML };
  function openPop(k) {
    const map = document.querySelector('#v-live #lvMap'), box = map && map.querySelector('.plpills'), p = box && box.querySelector(k === 'w' ? '.pw' : '.pr');
    if (!p) return;
    if (pop) { const same = pop.k === k; closePop(); if (same) return; }
    const [html, key] = BUILD[k]();
    const c = document.createElement('div'); c.className = 'plpop'; c.setAttribute('role', 'dialog');
    c.setAttribute('aria-label', k === 'w' ? 'Watching' : 'Riding now');
    c.innerHTML = html;
    const L = p.offsetLeft, T0 = p.offsetTop, pw = p.offsetWidth, ph = p.offsetHeight;
    c.style.left = L + 'px'; c.style.top = T0 + 'px';
    c.style.width = Math.max(pw, Math.min(340, map.clientWidth - 24 - L)) + 'px';
    box.appendChild(c); box.classList.add('popon');
    const P = pop = { k, c, p, key, box };
    wire(c, closePop);
    c.querySelector('.plsph').onclick = e => { e.stopPropagation(); closePop(); };
    c.addEventListener('click', e => e.stopPropagation());
    /* start clipped to the pill's own shape, then open out to the full card */
    const shut = () => `inset(0 ${c.offsetWidth - pw}px ${c.offsetHeight - ph}px 0 round ${ph / 2}px)`;
    P.shut = shut;
    c.style.transition = 'none'; c.style.clipPath = shut(); c.classList.add('shut');
    c.getBoundingClientRect();
    requestAnimationFrame(() => { if (pop !== P) return; c.style.transition = ''; c.style.clipPath = ''; c.classList.remove('shut'); p.classList.add('popsrc'); });
    P.out = e => { if (!c.contains(e.target)) { if (p.contains(e.target)) e.stopPropagation(); closePop(); } };
    P.esc = e => { if (e.key === 'Escape') closePop(); };
    setTimeout(() => { if (pop === P) { document.addEventListener('pointerdown', P.out, true); document.addEventListener('keydown', P.esc); } }, 0);
  }
  function closePop() {
    const P = pop; if (!P) return; pop = null;
    document.removeEventListener('pointerdown', P.out, true); document.removeEventListener('keydown', P.esc);
    const { c, p, box } = P;
    if (!c.isConnected) { p.classList.remove('popsrc'); box.classList.remove('popon'); return; }
    c.classList.add('shut'); c.style.clipPath = P.shut();
    setTimeout(() => { p.classList.remove('popsrc'); }, 300);
    setTimeout(() => { c.remove(); if (!pop) box.classList.remove('popon'); }, 430);
  }
  /* keep an open card up to date as people come and go (no row animation on refresh) */
  function refreshPop() {
    if (!pop) return;
    if (!pop.c.isConnected) { closePop(); return; }
    const [html, key] = BUILD[pop.k](); if (key === pop.key) return;
    pop.key = key; const sc = pop.c.querySelector('.plspl'), top = sc ? sc.scrollTop : 0;
    pop.c.innerHTML = html; const l = pop.c.querySelector('.plspl'); if (l) { l.classList.add('still'); l.scrollTop = top; }
    wire(pop.c, closePop); pop.c.querySelector('.plsph').onclick = e => { e.stopPropagation(); closePop(); };
  }
  function openList() { openPop('w'); }
  function openRiders() { openPop('r'); }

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

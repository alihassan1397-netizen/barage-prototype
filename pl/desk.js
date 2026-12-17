/* Desktop map dashboard (Ali 08:46-08:48Z Dec 17: "the desktop version should look different", picked "Map dashboard").
   On a computer with a wide window (html.noride, at least 1000 px wide):
   - a left sidebar replaces the bottom dock: logo, the tabs, and "Back to pitlean.com";
   - the live map stays open the whole time; it fills the screen on "Live map";
   - any other tab opens as a panel between the sidebar and the map (the map keeps running beside it).
   Phones and the iPhone app never get html.desk, so nothing changes there. */
(function () {
  'use strict';
  const H = document.documentElement;
  const css = `
html.desk{--dsb:232px;--dpw:452px}
html.desk .dock,html.desk .botfade,html.desk #recBtn{display:none!important}
html.desk body{overflow:hidden}
html.desk .wrap{max-width:none;padding:0;margin:0}
#dsb{display:none}
html.desk #dsb{display:flex;flex-direction:column;position:fixed;left:0;top:0;bottom:0;width:var(--dsb);z-index:60;padding:22px 14px 18px;gap:4px;
  background:#0c0c0e;border-right:1px solid rgba(255,255,255,.06);font-family:var(--sans,Inter,system-ui,sans-serif)}
#dsb .dlogo{display:flex;align-items:center;gap:11px;padding:0 10px 22px;color:#fff;text-decoration:none;font:800 21px/1 var(--sans,Inter,system-ui,sans-serif);letter-spacing:-.02em}
#dsb .dlogo img{width:34px;height:34px;border-radius:9px}
#dsb button{display:flex;align-items:center;gap:13px;width:100%;height:46px;padding:0 12px;border:0;border-radius:14px;background:none;color:rgba(255,255,255,.62);
  font:600 15px/1 var(--sans,Inter,system-ui,sans-serif);cursor:pointer;text-align:left;transition:background .18s,color .18s}
#dsb button svg{width:21px;height:21px;flex:0 0 21px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#dsb button:hover{background:rgba(255,255,255,.05);color:#fff}
#dsb button.on{background:rgba(255,255,255,.09);color:#fff}
#dsb button .lvd{width:9px;height:9px;border-radius:50%;background:#e8304a;box-shadow:0 0 0 0 rgba(232,48,74,.6);animation:dsbP 1.8s ease-out infinite;margin:0 6px}
@keyframes dsbP{0%{box-shadow:0 0 0 0 rgba(232,48,74,.55)}100%{box-shadow:0 0 0 9px rgba(232,48,74,0)}}
#dsb .dsp{flex:1}
#dsb .dback{display:flex;align-items:center;gap:10px;height:44px;padding:0 12px;border-radius:14px;color:rgba(255,255,255,.55);text-decoration:none;font:600 14px/1 var(--sans,Inter,system-ui,sans-serif);transition:background .18s,color .18s}
#dsb .dback:hover{background:rgba(255,255,255,.05);color:#fff}
#dsb .dback svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
/* the live map: always on, right of the sidebar (and right of the panel when one is open) */
html.desk #v-live{display:block!important;position:fixed!important;top:0;bottom:0;right:0;left:var(--dsb);transform:translateZ(0);z-index:1;opacity:1!important;animation:none!important;visibility:visible!important;
  margin:0!important;padding:0!important;width:auto!important}
html.desk.dpan #v-live{left:calc(var(--dsb) + var(--dpw))}
html.desk #v-live .lvtop{right:auto!important;width:min(560px,calc(100% - 96px))!important}
html.desk #v-live .lvtop .lvsb{width:100%!important}
/* every other tab: a panel next to the sidebar */
html.desk .view:not(#v-live){position:fixed!important;left:var(--dsb);top:0;bottom:0;width:var(--dpw);overflow-y:auto;overscroll-behavior:contain;transform:translateZ(0);
  z-index:5;background:#0f0f11;border-right:1px solid rgba(255,255,255,.06);padding:22px 20px 40px!important;margin:0!important;animation:none!important;scrollbar-width:none}
html.desk .view.vout:not(#v-live){display:none!important}
html.desk .view:not(#v-live).on{animation:dpIn .32s cubic-bezier(.2,.8,.25,1) both!important}
@keyframes dpIn{from{opacity:0;transform:translate3d(-14px,0,0)}to{opacity:1;transform:translateZ(0)}}
/* full pages opened from a tab stay inside the panel column */
html.desk .upg:not(.mfs){left:var(--dsb)!important;right:auto!important;width:var(--dpw)!important;border-right:1px solid rgba(255,255,255,.06)}
/* Ali 10:14-10:15Z Dec 17: no gap under pages (there is no dock on desktop), rider profiles and other full pages
   open in the panel column too (never stretched across the screen), the map beside them is only lightly dimmed */
/* the sticky profile header measures its top on phones (safe area); in the panel it sticks at 0, never over the list */
html.desk #v-riders .pfhead{top:0!important;background:#0f0f11!important;box-shadow:0 -200px 0 200px #0f0f11!important}
html.desk .upg,html.desk .upgdim{bottom:0!important}
html.desk .upg.wbar{padding-bottom:28px}
html.desk .upg>.in{max-width:none}
html.desk .upgdim{left:calc(var(--dsb) + var(--dpw))!important}
html.desk .upgdim.on{opacity:.28}
html.desk .rpg,html.desk .plfl,html.desk .plbv{left:var(--dsb)!important;right:auto!important;width:var(--dpw)!important;top:0!important;bottom:0!important;
  padding:22px 20px 40px!important;border-right:1px solid rgba(255,255,255,.06);background:#0f0f11!important;scrollbar-width:none}
html.desk .rpg.out,html.desk .plfl.out,html.desk .plbv.out{transform:translate3d(-24px,0,0)!important;opacity:0!important;transition:transform .22s,opacity .22s!important}
html.desk .scrim{left:calc(var(--dsb) + var(--dpw))!important}
html.desk .scrim.on{opacity:.45}
html.desk .sheet{left:calc(var(--dsb) + var(--dpw) / 2)!important;width:var(--dpw)!important;max-width:var(--dpw)!important}
/* the sync pill floats over the map on desktop instead of pushing the whole page down */
html.desk.plns{--plns:0px}
html.desk #plNs{left:calc(var(--dsb) + (100vw - var(--dsb)) / 2)!important;top:auto!important;bottom:22px!important}
html.desk #plNs:not(.pn-on){transform:translate(-50%,16px) scale(.96)}
html.desk.dpan #plNs{left:calc(var(--dsb) + var(--dpw) + (100vw - var(--dsb) - var(--dpw)) / 2)!important}
`;
  const ICON = {
    live: '<i class="lvd"></i>',
    home: '<svg viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15V15a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5.5H5.5A1.5 1.5 0 0 1 4 19z"/></svg>',
    rides: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="18.5" r="2.5"/><path d="M15.5 5.5H8a3.5 3.5 0 0 0 0 7h8a3.5 3.5 0 0 1 0 7H8.5"/></svg>',
    chats: '<svg viewBox="0 0 24 24"><path d="M12 3.5c4.7 0 8.5 3.4 8.5 7.6s-3.8 7.6-8.5 7.6c-1.1 0-2.2-.2-3.2-.5L4 20l1.3-3.9A7.2 7.2 0 0 1 3.5 11.1C3.5 6.9 7.3 3.5 12 3.5z"/></svg>',
    garage: '<svg viewBox="0 0 24 24"><path d="M3.5 20V9l8.5-5 8.5 5v11"/><path d="M7 20v-7h10v7M7 16.5h10"/></svg>',
    riders: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 20.5v-1a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v1z"/></svg>'
  };
  const TABS = [['live', 'Live map'], ['home', 'Home'], ['rides', 'Rides'], ['chats', 'Chats'], ['garage', 'Garage'], ['riders', 'Profile']];
  const cur = () => { const v = document.querySelector('.view.on'); return v ? v.id.slice(2) : 'home'; };
  const goTo = v => { try { if (!(window.PLX && PLX.S && PLX.S.me)) return; } catch (_) { return; } const b = document.querySelector('.dock [data-v="' + v + '"]'); if (b) b.click(); else if (typeof window.go === 'function') window.go(v); };
  let sb = null, booted = false;
  function build() {
    if (sb) return;
    const s = document.createElement('style'); s.textContent = css; document.head.append(s);
    sb = document.createElement('nav'); sb.id = 'dsb'; sb.setAttribute('aria-label', 'Sections');
    sb.innerHTML = `<a class="dlogo" href="/" target="_top" title="pitlean.com"><img src="icons/icon-192.png" alt="">Pitlean</a>` +
      TABS.map(([v, n]) => `<button type="button" data-dv="${v}">${ICON[v]}<span>${n}</span></button>`).join('') +
      `<div class="dsp"></div><a class="dback" href="/" target="_top"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>Back to pitlean.com</a>`;
    /* Ali 10:17Z Dec 17: a sidebar tab always wins: close an open chat, rider profile or page first */
    const clear = () => {
      const had = !!document.querySelector('#sheet.on,body>.rpg,body>.plfl,body>.plbv,body>.upg');
      try { const sh = document.getElementById('sheet'); if (sh && sh.classList.contains('on') && window.PLX && PLX.closeSheet) PLX.closeSheet(); } catch (_) {}
      document.querySelectorAll('body>.rpg,body>.plfl,body>.plbv').forEach(x => { x.classList.add('out'); setTimeout(() => x.remove(), 240); });
      try { window.UI && UI.closeAll(); } catch (_) {}
      return had;
    };
    sb.addEventListener('click', e => { const b = e.target.closest('[data-dv]'); if (!b) return; const v = b.dataset.dv; const had = clear(); if (v === cur() && v !== 'live' && !had) goTo('live'); else goTo(v); });
    document.body.append(sb);
  }
  function sync() {
    if (!sb) return;
    const v = cur();
    sb.querySelectorAll('[data-dv]').forEach(b => b.classList.toggle('on', b.dataset.dv === v));
    /* a panel is open when a tab other than Live is on, or a full page (settings, alerts, a rider profile) is open */
    const pg = !!document.querySelector('body>.upg:not(.mfs),body>.rpg,body>.plfl,body>.plbv,#sheet.on');
    H.classList.toggle('dpan', H.classList.contains('desk') && (v !== 'live' || pg));
  }
  function check() {
    const on = H.classList.contains('noride') && innerWidth >= 1000 && !/PitleanApp/i.test(navigator.userAgent);
    if (on === H.classList.contains('desk')) return;
    if (on) { build(); H.classList.add('desk'); boot(); }
    else H.classList.remove('desk', 'dpan');
    sync(); dispatchEvent(new Event('resize'));
  }
  /* the live map has to be built once even when the app opens on another tab */
  function boot() {
    if (booted) return;
    let ok = false; try { ok = !!(window.PLX && PLX.S && PLX.S.me); } catch (_) {}
    if (!ok) return setTimeout(boot, 250);
    booted = true;
    /* open on the live map, let its intro play out (up to 7 s), then show the tab that was asked for */
    const v = cur(); if (v === 'live') return;
    goTo('live'); const t0 = Date.now();
    const back = () => { if (cur() !== 'live') return; if (document.querySelector('#v-live .lvin') && Date.now() - t0 < 7000) return setTimeout(back, 200); goTo(v); };
    setTimeout(back, 400);
  }
  function start() {
    if (!document.querySelector('.dock [data-v]')) return setTimeout(start, 300);
    new MutationObserver(sync).observe(document.querySelector('.wrap') || document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    new MutationObserver(sync).observe(document.body, { childList: true });
    const shEl = document.getElementById('sheet'); if (shEl) new MutationObserver(sync).observe(shEl, { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', check);
    /* html.noride is set once the account has loaded */
    new MutationObserver(check).observe(H, { attributes: true, attributeFilter: ['class'] });
    check();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.PLDesk = { check, sync };
})();

/* Online/offline + synced/unsynced indicator, and offline launch (Ali 16:02-16:03Z Dec 16).
   - Registers sw.js so the app opens with no connection (phones and the iPhone app only).
   - A small pill drops in under the status bar (the app moves down to make room, so it covers nothing) while offline ("Offline · saved on this phone"),
     turns into "Syncing…" when the connection is back, then "All synced" and slides away.
   - Settings (account box) always shows the state: Online/Offline · All synced / Not synced yet · last sync time.
   State comes from PL.syncInfo() and the 'pl:sync' event (pl/auth.js). */
(function () {
  'use strict';
  const phone = !document.documentElement.classList.contains('noride');
  if ('serviceWorker' in navigator && phone && (location.protocol === 'https:' || location.hostname === 'localhost') && !/\/map\//.test(location.pathname)) {
    addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); });
  }

  const css = document.createElement('style');
  css.textContent = `
#plNs{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 6px);z-index:2147483000;display:flex;align-items:center;gap:7px;
  height:30px;padding:0 13px 0 10px;border-radius:15px;background:rgba(22,22,25,.92);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);
  box-shadow:0 6px 22px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.07);color:#fff;font:600 12.5px/1 Inter,system-ui,sans-serif;white-space:nowrap;
  transform:translate(-50%,-44px) scale(.96);opacity:0;pointer-events:none;transition:transform .42s cubic-bezier(.2,.9,.25,1),opacity .3s}
#plNs.on{transform:translate(-50%,0);opacity:1;pointer-events:auto}
/* Ali 10:06Z Dec 17: the pill must never cover anything. It drops in at the top and the app moves down
   to make room for it (page content, sub pages and the full-screen Live map), then moves back up. */
html{--plns:0px}
html.plns{--plns:42px}
html.plns body.recup{--plns:0px}
body{overflow-anchor:none;padding-top:var(--plns);transition:padding-top .42s cubic-bezier(.2,.9,.25,1)}
html body .upg{top:var(--plns)!important}
html body .mapc.lvmap.lvfs,html body .lvfs{top:var(--plns)!important;transition:top .42s cubic-bezier(.2,.9,.25,1)}
html body .mapc.full:not(.lvfs){top:var(--plns)!important}
#plNs i{width:8px;height:8px;border-radius:50%;flex:none;background:#f5a524;box-shadow:0 0 0 3px rgba(245,165,36,.18)}
#plNs.ok i{background:#1fae55;box-shadow:0 0 0 3px rgba(31,174,85,.2)}
#plNs.sy i{background:transparent;box-shadow:none;border:2px solid rgba(255,255,255,.25);border-top-color:#fff;width:11px;height:11px;animation:plNsR .8s linear infinite}
#plNs small{font-weight:500;opacity:.6;font-size:12px}
@keyframes plNsR{to{transform:rotate(360deg)}}
body.recup #plNs{display:none}
.pl-sync{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:13.5px;color:rgba(255,255,255,.78)}
.pl-sync i{width:8px;height:8px;border-radius:50%;background:#1fae55;flex:none}
.pl-sync.off i{background:#f5a524}
.pl-sync small{opacity:.55;font-size:12.5px}`;
  document.head.appendChild(css);

  const info = () => (window.PL && PL.syncInfo ? PL.syncInfo() : { online: navigator.onLine !== false, unsynced: false, syncing: false, last: 0, signedIn: false });
  const ago = t => {
    if (!t) return 'never';
    const s = (Date.now() - t) / 1000;
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };

  let pill = null, hideT = 0, wasOff = false, wasSyncing = false;
  function el() {
    if (pill) return pill;
    pill = document.createElement('div'); pill.id = 'plNs'; pill.setAttribute('role', 'status'); pill.setAttribute('aria-live', 'polite');
    pill.onclick = () => { if (pill.classList.contains('ok')) hide(); };
    document.body.appendChild(pill);
    return pill;
  }
  /* the pill sits at the top; html.plns makes the app step down so nothing is under it */
  const room = on => document.documentElement.classList.toggle('plns', on);
  function show(kind, html, ms) {
    const p = el(); clearTimeout(hideT);
    p.className = kind; p.innerHTML = html; room(true);
    requestAnimationFrame(() => p.classList.add('on'));
    if (ms) hideT = setTimeout(() => { p.classList.remove('on'); room(false); }, ms);
  }
  function hide() { if (pill) { clearTimeout(hideT); pill.classList.remove('on'); room(false); } }

  function render() {
    const s = info();
    if (!s.online) {
      wasOff = true;
      show('', '<i></i>Offline <small>· ' + (s.unsynced ? 'saved on this phone' : 'rides still record') + '</small>');
    } else if (s.syncing || (wasOff && s.unsynced)) {
      wasSyncing = true; show('sy', '<i></i>Syncing…');
    } else if (wasOff || wasSyncing) {
      wasOff = wasSyncing = false;
      if (s.unsynced) show('', '<i></i>Not synced yet <small>· will retry</small>', 3500);
      else show('ok', '<i></i>All synced', 1800);
    } else if (!s.unsynced) hide();
    /* Settings line */
    document.querySelectorAll('[data-pl-sync]').forEach(n => {
      n.className = 'pl-sync' + (!s.online || s.unsynced ? ' off' : '');
      n.innerHTML = '<i></i>' + (s.online ? 'Online' : 'Offline') + ' · ' +
        (s.syncing ? 'Syncing…' : s.unsynced ? 'Not synced yet' : 'All synced') +
        ' <small>· last sync ' + ago(s.last) + '</small>';
    });
  }
  addEventListener('pl:sync', render);
  addEventListener('online', () => setTimeout(render, 50));
  addEventListener('offline', render);
  /* the account box is drawn on demand: fill it as soon as it appears */
  new MutationObserver(() => { if (document.querySelector('[data-pl-sync]:empty')) render(); }).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => { if (document.querySelector('[data-pl-sync]')) render(); }, 30000);
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', render); else render();
  window.PLNS = { render };
})();

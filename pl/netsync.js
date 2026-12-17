/* Online/offline + synced/unsynced indicator, and offline launch (Ali 16:02-16:03Z Dec 16).
   - Registers sw.js so the app opens with no connection (phones and the iPhone app only).
   - A small pill (pl/notify.js) drops in at the top for a few seconds when you go offline ("Offline · saved on this phone"),
     shows "Syncing…" when the connection is back, then "All synced".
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

  /* the pill itself is pl/notify.js (plNote): small, at the top, temporary, hold / tap to pin / throw up to dismiss */
  let wasOff = false, wasSyncing = false, last = '';
  function show(kind, text, sub, ms) {
    const k = kind + text + (sub || '');
    if (k === last) return; last = k;
    if (window.plNote) plNote(text, { kind, sub, ms, sync: 1 });
  }
  function hide() { last = ''; }
  function render() {
    const s = info();
    if (!s.online) {
      wasOff = true;
      show('', 'Offline', s.unsynced ? 'saved on this phone' : 'rides still record', 4000);
    } else if (s.syncing || (wasOff && s.unsynced)) {
      wasSyncing = true; show('sync', 'Syncing…', '', 6000);
    } else if (wasOff || wasSyncing) {
      wasOff = wasSyncing = false;
      if (s.unsynced) show('', 'Not synced yet', 'will retry', 3500);
      else show('ok', 'All synced', '', 1800);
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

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
  /* Ali 10:55Z Dec 17: the sync pill showed far too often (every routine save flashed Syncing… / All synced).
     Now pills only appear around a real offline spell: "Offline" once it has lasted 4 s (at most every 3 min),
     then one "Back online · all synced" (or "Not synced yet") when it is over. Routine syncing shows nothing;
     Settings still shows the full state. */
  let offT = 0, shownOff = false, lastOffPill = 0, backT = 0;
  const say = (kind, text, sub, ms) => { if (window.plNote) plNote(text, { kind, sub, ms, sync: 1 }); };
  function render() {
    const s = info();
    if (!s.online) {
      clearTimeout(backT);
      if (!offT && !shownOff) offT = setTimeout(() => {
        offT = 0; const n = info();
        if (n.online) return;
        if (Date.now() - lastOffPill > 180000) { shownOff = true; lastOffPill = Date.now(); say('', 'Offline', n.unsynced ? 'saved on this phone' : 'rides still record', 3500); }
      }, 4000);
    } else {
      clearTimeout(offT); offT = 0;
      if (shownOff && !s.syncing && !s.unsynced) { shownOff = false; clearTimeout(backT); say('ok', 'Back online', 'all synced', 2000); }
      else if (shownOff && !backT) backT = setTimeout(() => { backT = 0; const n = info(); if (shownOff && n.online && n.unsynced) { shownOff = false; say('', 'Not synced yet', 'will retry', 3000); } }, 20000);
    }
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

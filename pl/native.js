/* Pitlean iPhone app only (Ali, Dec 16: "when I locked my phone ... it stopped updating others about my location").
   iOS freezes this page while the app is in the background, so during a ride the app itself keeps your Live map
   position going (your own live_pos row, same rules: only while you're Visible). This hands the app what it needs:
   the server address, your sign-in, and your Visible / hide-speed settings. Nothing runs in a normal browser. */
(function () {
  'use strict';
  const N = window.__PLN; if (!N || !N.native) return;
  const X = () => window.PLX || {};
  const post = m => { try { webkit.messageHandlers.pl.postMessage(m); } catch (_) {} };
  let last = '';
  async function send() {
    try {
      if (!window.PL || !PL.client) return;
      const cfg = window.PITLEAN_CONFIG || {};
      const { data } = await PL.client.auth.getSession(); const s = data && data.session;
      const S = X().S, me = S && S.me;
      const ref = (cfg.supabaseUrl || '').replace(/^https?:\/\//, '').split('.')[0];
      const m = { t: 'live', url: cfg.supabaseUrl || '', key: cfg.supabaseAnonKey || '', uid: s ? s.user.id : '',
        tok: s ? s.access_token : '', rt: s ? s.refresh_token : '', exp: s ? (s.expires_at || 0) : 0,
        sk: PL.client.auth.storageKey || ('sb-' + ref + '-auth-token'),
        vis: !!(s && me && me.live && me.live.on), spdHide: !!(me && me.spdHide) };
      const k = JSON.stringify(m); if (k === last) return; last = k; post(m);
    } catch (_) {}
  }
  /* the app renewed your sign-in during a long locked ride and wrote it into storage: pick it up */
  N.onSession = () => { last = ''; try { PL.client && PL.client.auth.getSession().then(send); } catch (_) {} };
  const start = () => {
    send();
    try { PL.client && PL.client.auth.onAuthStateChange(() => setTimeout(send, 0)); } catch (_) {}
    setInterval(send, 5000);
    document.addEventListener('visibilitychange', () => send());
  };
  if (window.PL && PL.ready && PL.ready.then) PL.ready.then(start, start); else setTimeout(start, 1500);
})();

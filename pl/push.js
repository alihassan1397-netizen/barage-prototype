/* Pitlean push notifications (iPhone app only). The native app hands us its device token through window.__PLN;
   we register it on the server (rpc push_register) so database triggers can push messages, friend requests,
   ride invites and admin alerts (pl/supabase-push.sql + Supabase function "push"). Tapping a notification
   opens the chat or the notifications list. Signing out removes this phone's token. */
(function () {
  const N = window.__PLN;
  if (!N || !N.native) return;
  const post = m => { try { webkit.messageHandlers.pl.postMessage(m); } catch (_) {} };
  let tok = N._tok || null, booted = false, sent = '';
  const opens = (N._open || []).slice();

  async function register() {
    const c = window.PL && PL.client, u = window.PL && PL.user;
    if (!c || !u || !tok) return;
    const key = u.id + ':' + tok; if (key === sent) return;
    const { error } = await c.rpc('push_register', { tok, plat: 'ios' });
    if (!error) sent = key;
  }
  function route(d) {
    if (!booted) { opens.push(d); return; }
    try {
      if (d && d.k === 'dm' && d.from && typeof dmOpen === 'function') { dmOpen(d.from); return; }
      const b = document.querySelector('[data-bell]'); if (b) b.click();
    } catch (_) {}
  }
  N.onPushToken = t => { tok = t; register(); };
  N.onPushOpen = d => route(d);
  /* a push arrived while the app is open or woken in the background (Ali 18:24Z Dec 17, "refresh like WhatsApp"):
     fetch the new messages straight away so the chat is already there when the rider looks */
  N.pushIn = d => { try { if (window.PLC && PLC.reload) PLC.reload(); if (d && d.k !== 'dm' && window.PLF && PLF.load) PLF.load(); } catch (_) {} };

  /* sign out: stop pushes to this phone before the session ends */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-pl-out]');
    if (!b || !tok || !window.PL || !PL.client) return;
    try { PL.client.rpc('push_unregister', { tok }).then(() => {}, () => {}); } catch (_) {}
    sent = '';
  }, true);

  if (window.PL && PL.ready) PL.ready.then(() => {
    post({ t: 'pushAsk' }); /* iOS asks "Allow notifications?" once; afterwards this just refreshes the token */
    register();
    setTimeout(() => { booted = true; while (opens.length) route(opens.shift()); }, 1500);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { post({ t: 'pushClear' }); register(); } });
})();

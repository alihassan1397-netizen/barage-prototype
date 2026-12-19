/* Pitlean Pro, "the Pitlean fam" (Ali 07:54Z Dec 16).
   AED 19.99 a month or AED 149.99 a year, 7-day free trial.
   Free: one bike, basic ride stats (distance, time, average), joining rides and clubs, ghost mode, safety reports.
   Pro: every sensor card, full ride history, unlimited bikes, hosting rides, creating clubs, being featured on the
   leaderboard, animated Instagram ride stories, map themes and the app colour.
   Ride data is ALWAYS saved in full. Without Pro it is only shown blurred behind "Join the Pitlean fam"; nothing is
   ever deleted (Ali's 03:51Z rule), so it all unlocks again the moment someone joins.
   Status is server-side (public.pro_members, pl/supabase-pro.sql). Until App Store billing exists, the admin
   (@alighoxt) switches Pro on and off for testing in Settings. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CK = 'pl:pro', LK = 'pl:pro:local';
  const DAY = 864e5, FREE_DAYS = 7, RED = '#e8304a';
  const PRICE = { m: 'AED 19.99', y: 'AED 149.99', ym: 'AED 12.50', save: 'Save 37%' };

  let st = { active: false, plan: null, until: 0, trialUsed: false, server: false };
  try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (c && c.until) st = { ...st, ...c, active: c.until > Date.now() }; } catch (_) {}
  let admin = false;
  const subs = new Set();
  const live = () => !!sb();

  /* ---------- status ---------- */
  /* until pl/supabase-pro.sql has been run on the server (my_pro missing), nothing is locked: Pro switches on with the SQL */
  let notReady = false;
  function is() { return notReady || (!!st.active && st.until > Date.now()); }
  function set(n) {
    const was = is(); st = { ...st, ...n }; st.active = st.until > Date.now();
    try { localStorage.setItem(CK, JSON.stringify({ plan: st.plan, until: st.until, trialUsed: st.trialUsed })); } catch (_) {}
    if (was !== is()) subs.forEach(f => { try { f(is()); } catch (_) {} });
  }
  async function load() {
    const c = sb();
    if (!c) { /* preview mode (no Supabase): a local switch stands in for the server */
      let l = null; try { l = JSON.parse(localStorage.getItem(LK) || 'null'); } catch (_) {}
      set({ plan: l && l.plan, until: (l && l.until) || 0, trialUsed: !!(l && l.trialUsed), server: false }); admin = true; return;
    }
    try { const { data } = await c.rpc('is_admin'); admin = !!data; } catch (_) {}
    try {
      const { data, error } = await c.rpc('my_pro');
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      const was = is(); notReady = false;
      set({ plan: r && r.plan, until: r && r.pro_until ? Date.parse(r.pro_until) : 0, trialUsed: !!(r && r.trial_used), server: true });
      if (was !== is()) subs.forEach(f => { try { f(is()); } catch (_) {} });
    } catch (e) {
      const m = String((e && e.message) || '');
      if (/my_pro|function|schema cache|does not exist|PGRST202/i.test(m) || (e && e.code === 'PGRST202')) { const was = is(); notReady = true; if (!was) subs.forEach(f => { try { f(true); } catch (_) {} }); }
      set({ server: false });
    }
  }
  const localSave = () => { try { localStorage.setItem(LK, JSON.stringify({ plan: st.plan, until: st.until, trialUsed: st.trialUsed })); } catch (_) {} };

  async function startTrial() {
    const c = sb();
    if (!c) { set({ plan: 'trial', until: Date.now() + 7 * DAY, trialUsed: true }); localSave(); return; }
    const { data, error } = await c.rpc('start_trial');
    if (error) {
      const m = String(error.message || '');
      if (/trial_used/.test(m)) { set({ trialUsed: true }); throw new Error('You have already used your free week.'); }
      if (/function|schema cache|does not exist/i.test(m)) throw new Error('Pitlean Pro is not switched on yet. Try again soon.');
      throw new Error('Could not start the trial. Check your connection.');
    }
    set({ plan: 'trial', until: Date.parse(data) || Date.now() + 7 * DAY, trialUsed: true });
  }
  async function adminSet(user, days) {
    const c = sb();
    if (!c) { set({ plan: days > 0 ? 'comp' : st.plan, until: days > 0 ? Date.now() + days * DAY : Date.now() - 1 }); localSave(); return; }
    const { error } = await c.rpc('admin_set_pro', { target: user, days });
    if (error) throw new Error(/admin only/.test(error.message) ? 'Admin only.' : /no rider/.test(error.message) ? 'No rider @' + user + '.' : /function|schema cache/i.test(error.message) ? 'Run the Pro SQL in Supabase first.' : error.message);
    const me = window.PL && PL.user && PL.user.username;
    if (me && user.replace(/^@/, '').toLowerCase() === me) await load();
  }

  /* ---------- gating ---------- */
  function gate(feature) { if (is()) return true; paywall(feature); return false; }
  const rideOld = r => r && !r.demo && Date.now() - (+r.t0 || 0) > FREE_DAYS * DAY;
  function rideLocked(r) { return !is() && rideOld(r); }

  /* ---------- styles ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .plpb{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 9px;border-radius:999px;font:800 11px/1 Barlow,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap;vertical-align:middle}
  .plpb.tick{width:24px;height:24px;padding:6px;box-sizing:border-box;justify-content:center;color:#fff;background:linear-gradient(135deg,#4aa8ff,#1d6fff);clip-path:polygon(50% 0,61% 11%,77% 7%,80% 23%,95% 30%,89% 45%,97% 60%,83% 69%,82% 85%,66% 86%,57% 99%,43% 91%,28% 99%,20% 85%,5% 82%,8% 66%,0 52%,10% 39%,6% 23%,22% 18%,30% 4%,45% 9%);filter:drop-shadow(0 0 6px rgba(45,140,255,.8))}
  .plpb.tick{border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
  .plpb.tick svg{width:12px;height:12px}
  .plpb.tick.big{width:64px;height:64px;padding:17px;cursor:default}.plpb.tick.big svg{width:30px;height:30px}
  .plpx{text-align:center;padding:6px 4px 2px}.plpx .big{margin:4px auto 14px;display:flex}.plpx h3{margin:0 0 8px;font:700 22px/1.1 Barlow,system-ui,sans-serif;text-transform:none;letter-spacing:0}
  .plpx p{margin:0 0 18px;color:rgba(255,255,255,.75);font-size:15px;line-height:1.4}.plpx .btn{width:100%;margin-top:8px}
  .pfh.pfpro{box-shadow:inset 0 -2px 0 #2d8cff,0 10px 30px -10px rgba(45,140,255,.5)}
  .pfh.pfpro .pfi .pfa{border:0!important;box-shadow:0 0 0 3px #0b0b0d,0 0 0 5px #2d8cff,0 0 24px rgba(45,140,255,.55)!important}
  .plpb.off{color:rgba(255,255,255,.62);background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);letter-spacing:.06em;text-transform:none;font-weight:700;font-size:12px}
  [data-plpro]{display:inline-flex;flex:none;opacity:0;transform:scale(.85);transition:opacity .3s,transform .35s cubic-bezier(.22,1.4,.36,1)}
  [data-plpro].in{opacity:1;transform:none}
  .prlk{position:relative;margin:14px 0 6px;border-radius:24px;overflow:hidden}
  .prlk>.prin{filter:blur(9px) saturate(.75);opacity:.75;pointer-events:none;user-select:none;-webkit-user-select:none}
  .prlk>.prcta{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:22px;
    background:radial-gradient(120% 80% at 50% 40%,rgba(10,10,12,.35),rgba(10,10,12,.78))}
  .prcta .prlki{width:46px;height:46px;border-radius:16px;display:grid;place-items:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);margin-bottom:12px}
  .prcta .prlki svg{width:22px;height:22px;color:#fff}
  .prcta b{font:700 19px/1.2 var(--sans,Inter,system-ui);color:#fff;letter-spacing:-.01em}
  .prcta p{margin:6px 0 16px;color:#c9c9cf;font:500 14px/1.4 var(--sans,Inter,system-ui);max-width:290px}
  .prbtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:14px 22px;background:#fff;color:#111;
    font:700 15px/1 var(--sans,Inter,system-ui);cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 8px 24px rgba(0,0,0,.35);transition:transform .15s}
  .prbtn:active{transform:scale(.97)}
  .prbtn .fam{width:18px;height:18px;border-radius:6px}
  .prsc{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .prsc .pc{background:#1a1a1e;border-radius:22px;padding:16px;min-height:104px;display:flex;flex-direction:column;gap:6px}
  .prsc .pc.w{grid-column:1/-1}
  .prsc .pc .cap{font:600 12.5px/1 var(--sans,Inter,system-ui);color:#9a9aa2}
  .prsc .pc .v{font:italic 800 34px/1 var(--cond,'Barlow Condensed',sans-serif);color:#fff;letter-spacing:-.01em}
  .prsc .pc .v small{font:600 14px/1 var(--sans,Inter,system-ui);color:#9a9aa2;font-style:normal;margin-left:4px}
  .prsc .pc svg.tr{width:100%;height:70px;display:block;margin-top:4px}
  .prsc .pc .lr{display:flex;gap:16px}
  .prold{position:relative}
  .prold>*:not(.prpill){filter:blur(6px) saturate(.6);opacity:.65}
  .prpill{position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:2;display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;
    background:rgba(12,12,14,.82);border:1px solid rgba(255,255,255,.14);color:#fff;font:700 12px/1 var(--sans,Inter,system-ui);white-space:nowrap}
  .prpill svg{width:13px;height:13px}
  .prban{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;margin:6px 0 12px;padding:14px 16px;border-radius:20px;cursor:pointer;
    background:linear-gradient(120deg,#2a1216,#1a1a1e 70%);color:#fff;font:600 14px/1.35 var(--sans,Inter,system-ui)}
  .prban img{width:36px;height:36px;border-radius:10px;flex:none}
  .prban span{flex:1}.prban em{font-style:normal;color:#ff8091;font-weight:700;white-space:nowrap}
  .prhint{text-align:center;color:#77777f;font:500 12.5px/1 var(--sans,Inter,system-ui);margin:18px 0 4px;display:flex;align-items:center;justify-content:center;gap:6px}
  .prhint i{display:block;width:34px;height:4px;border-radius:2px;background:#3a3a40}
  .prstory{width:100%;margin-top:12px;gap:10px}
  .prstory svg{width:18px;height:18px}

  /* paywall page */
  .prpg .uin{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 30px)}
  .prhero{position:relative;text-align:center;padding:28px 0 6px}
  .prhero .lg{width:92px;height:92px;border-radius:26px;display:block;margin:0 auto 18px;box-shadow:0 18px 50px rgba(232,48,74,.35),0 0 0 1px rgba(255,255,255,.08);animation:prfloat 4s ease-in-out infinite}
  @keyframes prfloat{50%{transform:translateY(-6px)}}
  .prhero::before{content:"";position:absolute;left:50%;top:-40px;width:420px;height:300px;transform:translateX(-50%);pointer-events:none;
    background:radial-gradient(closest-side,rgba(232,48,74,.32),transparent 75%);z-index:-1}
  .prhero h1{font:800 34px/1.05 var(--sans,Inter,system-ui)!important;letter-spacing:-.03em!important;text-transform:none!important;margin:0;color:#fff}
  .prhero h1 em{font-style:italic;font-family:var(--cond,'Barlow Condensed',sans-serif);font-weight:800;color:#ff3d58;letter-spacing:0;font-size:1.12em}
  .prhero p{color:#b5b5bc;font:500 15px/1.45 var(--sans,Inter,system-ui);margin:10px auto 0;max-width:330px}
  .prfl{list-style:none;margin:24px 0 8px;padding:6px 0;background:#1a1a1e;border-radius:24px}
  .prfl li{display:flex;align-items:center;gap:14px;padding:12px 18px;font:600 15px/1.3 var(--sans,Inter,system-ui);color:#eee;opacity:0;transform:translateY(8px);animation:prin .5s cubic-bezier(.2,.8,.25,1) forwards}
  .prfl li small{display:block;color:#8d8d95;font-weight:500;font-size:13px;margin-top:2px}
  .prfl li i{flex:none;width:34px;height:34px;border-radius:11px;display:grid;place-items:center;background:rgba(232,48,74,.14);color:#ff4d66}
  .prfl li i svg{width:18px;height:18px}
  .prfl li.on{background:rgba(232,48,74,.08)}
  @keyframes prin{to{opacity:1;transform:none}}
  .prpl{display:grid;gap:10px;margin:18px 0 6px}
  .prpl button{position:relative;display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:16px 18px;border-radius:20px;border:2px solid #2c2c32;background:#151518;color:#fff;cursor:pointer;transition:border-color .2s,background .2s}
  .prpl button.on{border-color:#fff;background:#1d1d21}
  .prpl button .rd{width:22px;height:22px;border-radius:50%;border:2px solid #55555c;flex:none;display:grid;place-items:center}
  .prpl button.on .rd{border-color:#fff}.prpl button.on .rd::after{content:"";width:11px;height:11px;border-radius:50%;background:#fff}
  .prpl b{display:block;font:700 16px/1.2 var(--sans,Inter,system-ui)}.prpl small{display:block;color:#9a9aa2;font:500 13px/1.3 var(--sans,Inter,system-ui);margin-top:3px}
  .prpl .pr{margin-left:auto;text-align:right;font:700 16px/1.2 var(--sans,Inter,system-ui);white-space:nowrap}
  .prpl .tag{position:absolute;top:-10px;right:16px;background:#e8304a;color:#fff;font:800 11px/1 var(--sans,Inter,system-ui);padding:5px 9px;border-radius:999px;text-transform:none;letter-spacing:0}
  .prgo{width:100%;margin-top:14px;padding:18px;font-size:16px}
  .prgo[disabled]{opacity:.55}
  .prsm{text-align:center;color:#8d8d95;font:500 12.5px/1.5 var(--sans,Inter,system-ui);margin:12px 6px 0}
  .prfree{margin-top:20px;padding:16px 18px;border-radius:20px;border:1px solid #2a2a30;color:#b5b5bc;font:500 13.5px/1.5 var(--sans,Inter,system-ui)}
  .prfree b{color:#fff}
  .prer{color:#ff6b7d;text-align:center;font:600 13.5px/1.4 var(--sans,Inter,system-ui);min-height:0;margin-top:10px}
  .prin2{text-align:center;padding:18px;border-radius:22px;background:linear-gradient(140deg,#2a1216,#1a1a1e);margin-top:18px}
  .prin2 b{font:700 18px/1.2 var(--sans,Inter,system-ui);color:#fff}.prin2 p{color:#b5b5bc;margin:6px 0 0;font:500 14px/1.4 var(--sans,Inter,system-ui)}

  /* settings: appearance + admin */
  .prset .sw8{display:flex;flex-wrap:wrap;gap:12px;padding:14px 16px 16px}
  .prset .sw8 button{width:40px;height:40px;border-radius:50%;border:0;background:var(--c);cursor:pointer;box-shadow:0 0 0 2px #1a1a1e,0 0 0 2px transparent;transition:box-shadow .2s,transform .15s}
  .prset .sw8 button.on{box-shadow:0 0 0 3px #1a1a1e,0 0 0 5px #fff}
  .prset .sw8 button:active{transform:scale(.92)}
  .prset .mth{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px;padding:14px 16px 16px}
  .prset .mth button{border:2px solid transparent;border-radius:16px;padding:0;overflow:hidden;background:#111;color:#fff;cursor:pointer;text-align:left}
  .prset .mth button.on{border-color:#fff}
  .prset .mth svg{display:block;width:100%;height:62px}
  .prset .mth span{display:block;padding:8px 10px;font:600 13px/1 var(--sans,Inter,system-ui)}
  .prset .prlkd{position:relative}
  .prset .prlkd>.ucard,.prset .prlkd>.urows{opacity:.5;filter:saturate(.4)}
  .prset .prlkd::after{content:"";position:absolute;inset:0;cursor:pointer}
  .prset .seclk{display:inline-flex;align-items:center;gap:5px;margin-left:8px;color:#ff8091;font-weight:700;text-transform:none;letter-spacing:0}
  .prset .seclk svg{width:12px;height:12px}
  .pradm{margin-top:18px;padding:16px;border-radius:20px;border:2px solid #f2b705;background:rgba(242,183,5,.06)}
  .pradm h3{text-transform:none!important;letter-spacing:0!important;margin:0 0 4px;color:#f2b705;font:800 15px/1.2 var(--sans,Inter,system-ui)}
  .pradm p{margin:0 0 12px;color:#c9c0a0;font:500 13px/1.4 var(--sans,Inter,system-ui)}
  .pradm .row2{display:flex;gap:8px;margin-top:10px}
  .pradm input{flex:1;min-width:0;background:#111;border:1px solid #3a3a40;border-radius:12px;color:#fff;padding:11px 12px;font:500 14px var(--sans,Inter,system-ui)}
  .pradm button{border:0;border-radius:999px;padding:11px 14px;background:#f2b705;color:#111;font:700 13px/1 var(--sans,Inter,system-ui);cursor:pointer;white-space:nowrap}
  .pradm button.gh{background:#2a2a2e;color:#fff}
  .pradm .msg{margin-top:10px;color:#f2d36b;font:600 13px/1.4 var(--sans,Inter,system-ui);min-height:1px}
  @media (prefers-reduced-motion: reduce){.prhero .lg{animation:none}.prfl li{animation:none;opacity:1;transform:none}}`;
  document.head.appendChild(css);

  const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>'),
    gauge: sv('<path d="M4 16a8 8 0 1116 0"/><path d="M12 16l4-5"/>'),
    clock: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    bike: sv('<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9l-1-2H7M15 9l1-2h2"/>'),
    flag: sv('<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>'),
    trophy: sv('<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5v1.5A3.5 3.5 0 008.3 11M16 6h3v1.5a3.5 3.5 0 01-3.3 3.5M12 13v4M8.5 20h7M10 17h4"/>'),
    story: sv('<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M9 15l2-3 2 2 2-4"/>'),
    palette: sv('<path d="M12 3a9 9 0 100 18c1.1 0 1.6-.8 1.6-1.6 0-1-.8-1.4-.8-2.3 0-.9.7-1.6 1.6-1.6H16a5 5 0 005-5C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>'),
    share: sv('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>')
  };
  const LOGO = 'icons/icon-192.png?v=3';

  /* ---------- paywall ---------- */
  const COPY = {
    ride: ['Your full ride data', 'Every lean angle, G-force peak and sensor card from this ride is saved. Join the Pitlean fam to see it all.'],
    others: ['Other riders\' ride details', 'Open any public ride to see its route, lean, G-force and laps, just like your own. Part of the Pitlean fam.'],
    history: ['Your full ride history', `Every ride you have recorded is saved. Free riders see the last ${FREE_DAYS} days; the fam sees all of it.`],
    bike: ['More than one bike', 'Free riders keep one bike in the garage. Join the Pitlean fam for the whole stable.'],
    host: ['Host group rides', 'Joining rides is always free. Hosting your own is for the Pitlean fam.'],
    club: ['Create a club', 'Joining clubs is always free. Starting your own is for the Pitlean fam.'],
    board: ['Get featured', 'Everyone can see the leaderboard. Only the Pitlean fam is ranked on it.'],
    theme: ['Make it yours', 'Map themes and your own app colour are part of the Pitlean fam.'],
    export: ['Ride stories', 'Turn any ride into an animated story for Instagram: the route drawing itself, your lean and G-force.'],
    any: ['Join the Pitlean fam', 'Everything Pitlean can do, on every ride.']
  };
  const FEATS = [
    ['ride', IC.gauge, 'Every sensor card', 'Lean, G-force and traces for every ride'],
    ['history', IC.clock, 'Full ride history', 'Every ride, forever, never deleted'],
    ['bike', IC.bike, 'Unlimited bikes', 'Your whole garage, each with its own log'],
    ['host', IC.flag, 'Host rides and create clubs', 'Lead the group, build your crew'],
    ['board', IC.trophy, 'Featured on the leaderboard', 'Get ranked with the fam'],
    ['export', IC.story, 'Animated ride stories', 'Premium Instagram stories of your rides'],
    ['theme', IC.palette, 'Map themes and app colour', 'Make Pitlean look like your bike']
  ];
  let plan = 'y';
  function paywall(feature) {
    if (!window.UI) return;
    const f = COPY[feature] ? feature : 'any', c = COPY[f];
    const body = () => {
      if (is()) {
        const d = new Date(st.until);
        return `<div class="prin2"><b>You're in the Pitlean fam</b><p>${st.plan === 'trial' ? 'Free trial' : st.plan === 'comp' ? 'Pro (given by Pitlean)' : st.plan === 'monthly' ? 'Monthly plan' : 'Yearly plan'} · until ${d.getDate()} ${d.toLocaleString(undefined, { month: 'long' })} ${d.getFullYear()}</p></div>`;
      }
      const trial = !st.trialUsed;
      return `<div class="prpl"><button type="button" data-pl="y" class="${plan === 'y' ? 'on' : ''}"><span class="tag">${PRICE.save}</span><span class="rd"></span><span><b>Yearly</b><small>${PRICE.ym} a month, billed yearly</small></span><span class="pr">${PRICE.y}</span></button>
        <button type="button" data-pl="m" class="${plan === 'm' ? 'on' : ''}"><span class="rd"></span><span><b>Monthly</b><small>Cancel anytime</small></span><span class="pr">${PRICE.m}</span></button></div>
        <button class="btn wh prgo" type="button" id="prGo">${trial ? 'Start 7-day free trial' : 'Join the Pitlean fam'}</button>
        <div class="prer" id="prEr"></div>
        <p class="prsm">${trial ? 'Free for 7 days. Nothing is charged: paid plans open with the Pitlean iPhone app.' : 'Paid plans open with the Pitlean iPhone app on the App Store.'}</p>`;
    };
    UI.page(`${UI.backBar('Back')}<div class="prhero"><img class="lg" src="${LOGO}" alt=""><h1>${is() ? 'Welcome to the <em>Pitlean fam</em>' : f === 'any' ? 'Join the <em>Pitlean fam</em>' : esc(c[0])}</h1><p>${is() ? 'Everything below is unlocked on every ride.' : esc(c[1])}</p></div>
      <ul class="prfl">${FEATS.map((x, i) => `<li class="${x[0] === f || (f === 'club' && x[0] === 'host') ? 'on' : ''}" style="animation-delay:${80 + i * 55}ms"><i>${x[1]}</i><span>${esc(x[2])}<small>${esc(x[3])}</small></span></li>`).join('')}</ul>
      <div id="prBody">${body()}</div>
      <div class="prfree"><b>Always free:</b> recording rides, distance and time, one bike, joining group rides and clubs, ghost mode and safety reports.<br><b>Your rides are never deleted.</b> If you leave the fam they stay saved and unlock again when you come back.</div>`,
    { cls: 'prpg', bar: false, wire: (m, rec) => {
      const wireB = () => {
        m.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { plan = b.dataset.pl; m.querySelectorAll('[data-pl]').forEach(x => x.classList.toggle('on', x === b)); try { window.sfx && sfx('tick'); } catch (_) {} });
        const g = m.querySelector('#prGo'); if (!g) return;
        g.onclick = async () => {
          const er = m.querySelector('#prEr'); er.textContent = '';
          if (st.trialUsed) { toast('Paid plans open with the Pitlean iPhone app'); return; }
          g.disabled = true; g.textContent = 'Starting your free week…';
          try {
            await startTrial();
            try { window.sfx && sfx('save'); } catch (_) {}
            toast('Welcome to the Pitlean fam'); UI.close(rec);
          } catch (x) { er.textContent = x.message; g.disabled = false; g.textContent = 'Start 7-day free trial'; }
        };
      };
      wireB();
    } });
  }
  const toast = t => { const f = X().toast; if (f) f(t); };

  /* ---------- locked blocks ---------- */
  function lockHTML(inner, feature, title, text) {
    const c = COPY[feature] || COPY.any;
    return `<div class="prlk"><div class="prin" aria-hidden="true">${inner}</div><div class="prcta"><div class="prlki">${IC.lock}</div><b>${esc(title || c[0])}</b><p>${esc(text || c[1])}</p><button class="prbtn" type="button" data-pro="${esc(feature)}"><img class="fam" src="${LOGO}" alt="">Join the Pitlean fam</button></div></div>`;
  }
  /* sensor cards for one ride: max lean, peak G, lean trace, G trace. Values come from the saved track: [lat,lng,secs,kmh,lean,g*100] */
  function trace(vals, signed, col) {
    const n = vals.length; if (n < 2) return '';
    const W = 300, H = 70, step = Math.max(1, Math.floor(n / 160)), pts = [];
    let mx = 0; for (const v of vals) mx = Math.max(mx, Math.abs(v)); mx = mx || 1;
    for (let i = 0; i < n; i += step) { const x = i / (n - 1) * W, y = signed ? H / 2 - vals[i] / mx * (H / 2 - 4) : H - 3 - Math.abs(vals[i]) / mx * (H - 8); pts.push(x.toFixed(1) + ',' + y.toFixed(1)); }
    const line = 'M' + pts.join('L');
    const area = signed ? '' : `<path d="${line}L${W},${H}L0,${H}Z" fill="${col}" opacity=".18"/>`;
    return `<svg class="tr" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${signed ? `<line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#3a3a40" stroke-dasharray="3 4"/>` : ''}${area}<path d="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function sensorCards(r) {
    const T = (r.track || []).filter(p => p && p.length > 4);
    const lean = T.map(p => +p[4] || 0), g = T.map(p => (+p[5] || 0) / 100);
    const gPeak = r.g ? +r.g : (g.length ? Math.max(...g) : 0);
    let corners = 0, inC = false; for (const v of lean) { const a = Math.abs(v) >= 20; if (a && !inC) corners++; inC = Math.abs(v) >= 14 ? (inC || a) : false; }
    return `<div class="prsc">
      <div class="pc"><span class="cap">Max lean</span><div class="lr"><div class="v">${r.leanL || 0}°<small>L</small></div><div class="v">${r.leanR || 0}°<small>R</small></div></div></div>
      <div class="pc"><span class="cap">Peak G-force</span><div class="v">${gPeak ? gPeak.toFixed(2) : '–'}<small>G</small></div></div>
      ${lean.length > 1 ? `<div class="pc w"><span class="cap">Lean through the ride · left up, right down</span>${trace(lean, true, '#ff4d66')}</div>` : ''}
      ${g.some(v => v > .05) ? `<div class="pc w"><span class="cap">G-force through the ride</span>${trace(g, false, '#ffffff')}</div>` : ''}
      <div class="pc"><span class="cap">Corners over 20°</span><div class="v">${corners}</div></div>
      <div class="pc"><span class="cap">Data points</span><div class="v">${(T.length || 0).toLocaleString()}</div></div></div>`;
  }
  /* the block the ride pages show under the basic stats: open for the fam, blurred for everyone else */
  /* noStory: the Ride log page has its own glowing Share ride button at the top (Ali 17:21Z Dec 16) */
  function rideBlock(r, noStory) {
    const h = `<h2 style="margin-top:22px">Sensor data</h2>`, sb = noStory ? '' : storyBtn(r);
    if (is()) return h + sensorCards(r) + sb;
    return h + lockHTML(sensorCards(r), 'ride', 'Your full ride data is saved', 'Lean, G-force and every sensor card from this ride. Join the Pitlean fam to unlock them.') + sb;
  }
  function storyBtn(r) { if (!r || r.demo || !r.track || r.track.length < 3) return ''; return `<button class="btn prstory" type="button" data-story="${esc(r.id)}">${IC.share}Share ride story${is() ? '' : ' ' + IC.lock}</button>`; }
  /* Ride log: compact green pill on the right, just above the route map, pulsing like it has energy */
  function shareBtn(r) { if (!r || r.demo || !r.track || r.track.length < 3) return ''; return `<button class="rlshare" type="button" data-story="${esc(r.id)}" aria-label="Share ride story"><i aria-hidden="true"></i>${IC.share}<span>Share ride</span>${is() ? '' : IC.lock}</button>`; }
  const swipeHint = () => `<p class="prhint"><i></i></p><p class="prhint" style="margin-top:6px">Swipe down to dismiss</p>`;

  function wire(root, rides) {
    root.querySelectorAll('[data-pro]').forEach(b => b.onclick = e => { e.stopPropagation(); e.preventDefault(); paywall(b.dataset.pro); });
    root.querySelectorAll('[data-story]').forEach(b => b.onclick = e => {
      e.stopPropagation(); if (!gate('export')) return;
      const id = b.dataset.story, S = X().S, r = (rides || []).find(x => x.id === id) || (S && S.rides.find(x => x.id === id));
      if (r && window.PLStory) PLStory.open(r);
    });
  }

  /* ---------- appearance (Pro): app colour + map themes ---------- */
  const ACCENTS = [['#e8304a', 'Pitlean red'], ['#ff6a1a', 'Orange'], ['#f2b705', 'Yellow'], ['#3fbf5f', 'Green'], ['#16a6b6', 'Teal'], ['#3a7bd5', 'Blue'], ['#8e5cf7', 'Purple'], ['#e84393', 'Pink'], ['#eeeeee', 'White']];
  /* each theme: background, land, water, park, roads (minor to motorway), buildings, labels, label halo */
  const THEMES = {
    graphite: { n: 'Graphite' },
    midnight: { n: 'Midnight', bg: '#1a2238', land: '#1d2640', water: '#0a0f1c', park: '#1b2a3c', sand: '#20283f', roads: ['#4a5c86', '#56699a', '#6378ad', '#7086c0', '#a8bdf0'], bld: ['#222c48', '#2c3858'], lab: '#cfdcff', halo: 'rgba(6,10,20,.92)' },
    desert: { n: 'Desert', bg: '#3b3026', land: '#3e3228', water: '#142026', park: '#3a3a28', sand: '#4a3b2b', roads: ['#8d7558', '#9c8263', '#ab906d', '#bc9f78', '#ecd2a6'], bld: ['#463a2e', '#57483a'], lab: '#f3e3c8', halo: 'rgba(30,22,14,.92)' },
    /* Stealth = blacked out with red trim (Ali 10:06Z Dec 17: it looked the same as Graphite): pitch-black ground and buildings,
       roads barely there, motorways a deep Pitlean red so it reads as its own theme next to grey Graphite */
    stealth: { n: 'Stealth', bg: '#050505', land: '#060606', water: '#000000', park: '#070807', sand: '#080808', roads: ['#1c1c1e', '#232325', '#2b2b2e', '#5a1622', '#c4243d'], bld: ['#0b0b0c', '#141415'], lab: '#c98b95', halo: 'rgba(0,0,0,.95)' },
    arctic: { n: 'Arctic', bg: '#dfe3e8', land: '#e3e7ec', water: '#a9bccd', park: '#cfdcd0', sand: '#e6e1d6', roads: ['#ffffff', '#ffffff', '#ffffff', '#fdfdfd', '#ffd9a0'], bld: ['#cfd4db', '#bfc6cf'], lab: '#2c3138', halo: 'rgba(255,255,255,.92)' }
  };
  const S_ = () => X().S;
  function accent() { const S = S_(); const a = S && S.me && S.me.accent; return is() && a && ACCENTS.some(x => x[0] === a) ? a : RED; }
  function themeKey() { const S = S_(); const t = S && S.me && S.me.mapTheme; return is() && t && THEMES[t] ? t : 'graphite'; }
  const ROADS = { minor: 0, r3: 1, r2: 2, r1: 3, r1i: 2, r0: 4 };
  /* paint overrides for one layer under the current theme, or null */
  function paintFor(L, th) {
    if (!th.bg) return null;
    const id = L.id;
    if (L.type === 'background') return { 'background-color': th.bg };
    if (L.type === 'fill') {
      if (id === 'water' || /water/.test(id)) return { 'fill-color': th.water };
      if (id === 'park') return { 'fill-color': th.park };
      if (id === 'sand' || id === 'ice') return { 'fill-color': th.sand };
      if (id === 'world' || id === 'land') return { 'fill-color': th.land };
      return null;
    }
    if (L.type === 'line') {
      if (id === 'wway') return { 'line-color': th.water };
      if (id in ROADS) return { 'line-color': th.roads[ROADS[id]] };
      if (id === 'bnd') return { 'line-color': th.roads[2] };
      return null;
    }
    if (L.type === 'fill-extrusion' && id !== 'burj') return { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'h'], 0], 0, th.bld[0], 300, th.bld[1]] };
    if (L.type === 'symbol') return { 'text-color': th.lab, 'text-halo-color': th.halo };
    return null;
  }
  /* m3Style() passes every map style through here */
  function themeStyle(style) {
    try {
      const th = THEMES[themeKey()]; if (!th.bg || !style || !style.layers) return style;
      style.layers.forEach(L => { const p = paintFor(L, th); if (p) L.paint = { ...(L.paint || {}), ...p }; });
    } catch (_) {}
    return style;
  }
  /* re-colour maps that are already open */
  function restyleOpen() {
    const th = THEMES[themeKey()];
    document.querySelectorAll('.m3').forEach(el => {
      const mv = el._m3, m = mv && mv.map; if (!m || !m.getStyle) return;
      try {
        if (!m._plOrig) { m._plOrig = {}; }
        (m.getStyle().layers || []).forEach(L => {
          const keys = Object.keys(paintFor(L, THEMES.midnight) || {});
          keys.forEach(k => { const key = L.id + '|' + k; if (!(key in m._plOrig)) m._plOrig[key] = m.getPaintProperty(L.id, k); });
          const p = paintFor(L, th);
          keys.forEach(k => { const v = p ? p[k] : m._plOrig[L.id + '|' + k]; if (v !== undefined) m.setPaintProperty(L.id, k, v); });
        });
      } catch (_) {}
    });
  }
  function themeThumb(k) {
    const t = THEMES[k], bg = t.bg || '#414143', w = t.water || '#18191b', r = t.roads ? t.roads[4] : '#c9c9cc', r2 = t.roads ? t.roads[2] : '#9c9ba0', b = t.bld ? t.bld[1] : '#353539';
    return `<svg viewBox="0 0 120 62" preserveAspectRatio="xMidYMid slice"><rect width="120" height="62" fill="${bg}"/><path d="M80 0h40v62H95c-8-14-6-30-15-62z" fill="${w}"/><rect x="14" y="10" width="14" height="12" rx="2" fill="${b}"/><rect x="40" y="36" width="16" height="14" rx="2" fill="${b}"/><path d="M-4 48C30 40 50 20 92 14" stroke="${r}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M30 -2C34 20 40 40 36 64" stroke="${r2}" stroke-width="2.2" fill="none"/></svg>`;
  }
  function settingsHTML() {
    const on = is(), S = S_(), acc = (S && S.me && S.me.accent) || RED, th = (S && S.me && S.me.mapTheme) || 'graphite';
    const lk = on ? '' : `<span class="seclk">${IC.lock}Pitlean fam</span>`;
    const d = st.until ? new Date(st.until) : null;
    const status = on ? `${st.plan === 'trial' ? 'Free trial' : 'Member'} · until ${d.getDate()} ${d.toLocaleString(undefined, { month: 'short' })}` : (st.until ? 'Ended' : 'Free plan');
    return `<div class="prset">
      <span class="cap secl">Pitlean fam</span><div class="urows"><button class="urow" type="button" id="prSt"><img src="${LOGO}" alt="" style="width:26px;height:26px;border-radius:8px"><b>${on ? "You're in the fam" : 'Join the Pitlean fam'}</b><span>${esc(status)}</span><i>${(window.UI && UI.I.chev) || ''}</i></button></div>
      <span class="cap secl">App colour${lk}</span><div class="${on ? '' : 'prlkd'}" data-prlk="theme"><div class="ucard" style="padding:0"><div class="sw8">${ACCENTS.map(([c, n]) => `<button type="button" data-acc="${c}" style="--c:${c}" class="${on && acc === c ? 'on' : !on && c === RED ? 'on' : ''}" aria-label="${esc(n)}"></button>`).join('')}</div></div></div>
      <span class="cap secl">Map theme${lk}</span><div class="${on ? '' : 'prlkd'}" data-prlk="theme"><div class="ucard" style="padding:0"><div class="mth">${Object.keys(THEMES).map(k => `<button type="button" data-mth="${k}" class="${(on ? th : 'graphite') === k ? 'on' : ''}">${themeThumb(k)}<span>${esc(THEMES[k].n)}</span></button>`).join('')}</div></div></div>
      ${admin ? adminHTML() : ''}</div>`;
  }
  function adminHTML() {
    const me = (window.PL && PL.user && PL.user.username) || 'you';
    return `<div class="pradm"><h3>Pro test switch (admin)</h3><p>Until App Store billing is set up, switch Pitlean Pro on or off here. Nothing about anyone's rides changes; only what they can see.</p>
      <div class="urows" style="background:transparent"><div class="urow sw-row" style="padding:6px 0"><b>@${esc(me)} is Pro</b><span></span><button class="sw" type="button" role="switch" id="prMe" aria-checked="${is()}"></button></div></div>
      <div class="row2"><input id="prU" placeholder="username" autocapitalize="off" autocomplete="off" spellcheck="false"><button type="button" id="prG">Give 30 days</button><button type="button" class="gh" id="prX">End Pro</button></div>
      <div class="msg" id="prM">${st.server || !live() ? '' : 'Run pl/supabase-pro.sql in Supabase to switch Pro on.'}</div></div>`;
  }
  function settingsWire(m) {
    const root = m.querySelector('.prset'); if (!root) return;
    const redraw = () => { root.outerHTML = settingsHTML(); settingsWire(m); };
    const st_ = root.querySelector('#prSt'); st_ && (st_.onclick = () => paywall('any'));
    root.querySelectorAll('[data-prlk]').forEach(el => { if (el.classList.contains('prlkd')) el.onclick = e => { e.stopPropagation(); paywall('theme'); }; });
    if (is()) {
      root.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { const S = S_(); S.me.accent = b.dataset.acc; X().save && X().save(); X().render && X().render(); root.querySelectorAll('[data-acc]').forEach(x => x.classList.toggle('on', x === b)); try { window.sfx && sfx('tick'); } catch (_) {} });
      root.querySelectorAll('[data-mth]').forEach(b => b.onclick = () => { const S = S_(); S.me.mapTheme = b.dataset.mth; X().save && X().save(); restyleOpen(); root.querySelectorAll('[data-mth]').forEach(x => x.classList.toggle('on', x === b)); try { window.sfx && sfx('tick'); } catch (_) {} toast(THEMES[b.dataset.mth].n + ' map theme'); });
    }
    const msg = t => { const e = root.querySelector('#prM'); if (e) e.textContent = t; };
    const me = root.querySelector('#prMe');
    me && (me.onclick = async () => {
      const on = me.getAttribute('aria-checked') !== 'true', u = (window.PL && PL.user && PL.user.username) || 'me';
      me.setAttribute('aria-checked', on);
      try { await adminSet(u, on ? 30 : 0); if (!live()) await load(); redraw(); toast(on ? 'Pro on for @' + u + ' (30 days)' : 'Pro off for @' + u); } catch (x) { me.setAttribute('aria-checked', !on); msg(x.message); }
    });
    const ui = root.querySelector('#prU'), gv = root.querySelector('#prG'), ex = root.querySelector('#prX');
    const run = async days => { const u = (ui.value || '').trim().replace(/^@/, ''); if (!u) { msg('Type a username first.'); return; } msg('…'); try { await adminSet(u, days); msg(days > 0 ? '@' + u + ' is Pro for 30 days.' : 'Pro ended for @' + u + '. Their rides stay saved.'); } catch (x) { msg(x.message); } };
    gv && (gv.onclick = () => run(30)); ex && (ex.onclick = () => run(0));
  }

  /* ---------- leaderboard rows ---------- */
  function boardNote() {
    return `<button class="prban" type="button" data-pro="board"><img src="${LOGO}" alt=""><span>You're not on the leaderboard yet. Only the Pitlean fam is featured.</span><em>Join</em></button>`;
  }

  /* ---------- start ---------- */
  subs.add(() => { try { X().render && X().render(); restyleOpen(); } catch (_) {} if (window.PLB) PLB.refresh(); });
  (async () => { try { if (window.PL && PL.ready) await PL.ready; } catch (_) {} await load(); if (is()) restyleOpen(); })();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
  setInterval(() => { if (st.until && st.active && st.until <= Date.now()) set({}); }, 60000);

  /* ---------- other riders: are they Pro? (Ali 07:43Z Dec 19: rider profiles show Pro or not) ---------- */
  /* is_pro(uid) is a security definer RPC any signed-in rider can call; it returns only true/false, never plan or dates */
  const ofC = {};
  function of(uid) {
    const me = window.PL && PL.user && PL.user.id;
    if (!uid) return Promise.resolve(null);
    if (uid === 'me' || uid === me) return Promise.resolve(is());
    const c = sb(); if (!c) return Promise.resolve(null);
    const h = ofC[uid]; if (h && Date.now() - h.t < 60000) return h.p;
    const p = c.rpc('is_pro', { uid }).then(({ data, error }) => error ? null : !!data, () => null);
    ofC[uid] = { t: Date.now(), p }; return p;
  }
  const BOLT = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M13.5 2 4 13.5h6.2L9 22l10-12h-6.4z"/></svg>';
  /* Ali 08:15Z Dec 19 picked design D, 08:16Z: in BLUE: blue bolt "verified" tick by the name + blue ring round the avatar + blue glow under the card */
  function badge(on) { return on == null ? '' : on ? `<button type="button" class="plpb tick" aria-label="Pitlean Pro member. Tap for details">${BOLT}</button>` : '<span class="plpb off" title="Not a Pro member">Free</span>'; }
  function fill(el, uid) { const s = el && el.querySelector('[data-plpro]'); if (!s) return; (window.PRO && PRO.of || of)(uid).then(v => { if (!s.isConnected || v == null) return; s.innerHTML = badge(v); s.classList.add('in'); const h = s.closest('.pfh'); if (h) h.classList.toggle('pfpro', !!v); }); }
  /* Ali 08:34Z Dec 19: tapping the blue tick explains it ("Pitlean Pro member", not "subscriber") */
  function tickInfo(btn) {
    const h = btn.closest('.pfh'), u = h && h.querySelector('.pfu'), handle = u ? (u.textContent.split('·')[0] || '').trim() : '';
    const own = !!btn.closest('#v-riders'), md = window.modal;
    const html = `<div class="plpx"><span class="plpb tick big">${BOLT}</span><h3>Pitlean Pro member</h3><p>${own ? 'You are' : esc(handle || 'This rider') + ' is'} a member of the Pitlean fam. The blue tick shows on the profile of every Pro member.</p>`
      + (is() ? '' : '<button class="btn" type="button" data-plpj>Join the Pitlean fam</button>') + '<button class="btn pri" type="button" data-plpok>Got it</button></div>';
    if (typeof md !== 'function') return;
    md(html);
    const mc = document.getElementById('mc'); if (!mc) return;
    const ok = mc.querySelector('[data-plpok]'); if (ok) ok.onclick = () => window.closeModal && closeModal();
    const j = mc.querySelector('[data-plpj]'); if (j) j.onclick = () => { window.closeModal && closeModal(); setTimeout(() => paywall(), 120); };
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.plpb.tick:not(.big)'); if (!b) return; e.preventDefault(); e.stopPropagation(); tickInfo(b); }, true);

  window.PRO = {
    is, gate, paywall, load, startTrial, rideLocked, rideBlock, sensorCards, lockHTML, storyBtn, shareBtn, swipeHint, wire,
    accent, themeStyle, restyleOpen, settingsHTML, settingsWire, boardNote, FREE_DAYS,
    isAdmin: () => admin, of, badge, fill, state: () => ({ ...st, active: is() }), on: f => subs.add(f), icons: IC
  };
})();

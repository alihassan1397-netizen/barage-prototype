/* Pitlean web: accounts (email code sign-up, email/username + password sign-in),
   per-account data sync, and the "riding is phone only" rule.
   Loaded before the app. The app waits for PL.ready before it boots. */
(function () {
  'use strict';
  const CFG = window.PITLEAN_CONFIG || {};
  const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
  const KEY = 'barage:v2';            /* app state key (kept from the prototype) */
  const K_UID = 'pl:uid', K_TS = 'pl:ts', K_FRESH = 'pl:fresh', K_USER = 'pl:user';
  const sb = LIVE ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }) : null;

  /* ---------- device: riding and sensors only on a phone or tablet ---------- */
  const ua = navigator.userAgent || '';
  const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isPhone = /iPhone|iPod|Android|Mobile/i.test(ua) || isIPad;
  const canRide = () => isPhone || /[?&]ride=1\b/.test(location.search);
  /* Ali 06:46Z Dec 16: no RIDE button at all on computers */
  if (!canRide()) document.documentElement.classList.add('noride');

  /* ---------- tiny helpers ---------- */
  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} },
    del: k => { try { localStorage.removeItem(k); } catch (_) {} }
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* a slow or dead connection must never hold the app at launch */
  const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timed out')), ms))]);
  const USER_RE = /^[a-z0-9_.]{3,20}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const normUser = u => String(u || '').trim().replace(/^@/, '').toLowerCase();
  async function sha(s) {
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
    catch (_) { return 'x' + s.length + s; }
  }
  const niceErr = e => {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Something went wrong');
    if (/invalid login credentials/i.test(m)) return 'That email, username or password is not right.';
    if (/token has expired|otp.*(expired|invalid)|invalid.*otp/i.test(m)) return 'That code is wrong or has expired. Ask for a new one.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
    if (/not authorized/i.test(m)) return 'Email sending is not set up yet on the server.';
    if (/failed to fetch|network/i.test(m)) return 'No connection. Check your internet and try again.';
    return m;
  };

  /* ---------- preview backend (no server configured): accounts live in this browser ---------- */
  const PV = {
    acc: () => { try { return JSON.parse(ls.get('pl:pv:acc') || '[]'); } catch (_) { return []; } },
    save: a => ls.set('pl:pv:acc', JSON.stringify(a)),
    code: null, codeFor: null,
    sendCode(email) { this.code = String(Math.floor(100000 + Math.random() * 900000)); this.codeFor = email; return this.code; },
    verify(email, code) { return this.codeFor === email && this.code === String(code).trim(); }
  };

  /* ---------- account API (one shape for live and preview) ---------- */
  const API = {
    async session() {
      if (LIVE) {
        let u = null; try { const { data } = await within(sb.auth.getSession(), 6000); u = data && data.session && data.session.user; } catch (_) {}
        /* offline with an expired token: Supabase can't renew it, but keeps it saved. Trust it when it's
           the same account that last used this phone (it renews itself once the connection is back). */
        if (!u) try {
          const raw = JSON.parse(ls.get(sb.auth.storageKey) || 'null'), su = raw && (raw.user || (raw.currentSession && raw.currentSession.user));
          const last = JSON.parse(ls.get(K_USER) || 'null');
          if (su && last && su.id === last.id && raw.refresh_token) u = su;
        } catch (_) {}
        return u ? { id: u.id, email: u.email, provider: (u.app_metadata && u.app_metadata.provider) || 'email' } : null;
      }
      try { return JSON.parse(ls.get('pl:pv:sess') || 'null'); } catch (_) { return null; }
    },
    async profile(uid) {
      if (LIVE) { const { data, error } = await sb.from('profiles').select('username').eq('id', uid).maybeSingle(); if (error) throw error; return data; }
      const a = PV.acc().find(x => x.id === uid); return a && a.username ? { username: a.username } : null;
    },
    async sendCode(email, create) {
      if (LIVE) { const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: !!create } }); if (error) throw error; return null; }
      if (!create && !PV.acc().some(a => a.email === email)) throw new Error('No account uses that email.');
      return PV.sendCode(email);
    },
    async verifyCode(email, code) {
      if (LIVE) { const { data, error } = await sb.auth.verifyOtp({ email, token: String(code).trim(), type: 'email' }); if (error) throw error; return { id: data.user.id, email: data.user.email }; }
      if (!PV.verify(email, code)) throw new Error('That code is wrong or has expired. Ask for a new one.');
      const a = PV.acc(); let u = a.find(x => x.email === email);
      if (!u) { u = { id: 'pv-' + Date.now().toString(36), email }; a.push(u); PV.save(a); }
      const s = { id: u.id, email }; ls.set('pl:pv:sess', JSON.stringify(s)); return s;
    },
    async usernameFree(name) {
      if (LIVE) { const { data, error } = await sb.from('profiles').select('id').eq('username', name).maybeSingle(); if (error) throw error; return !data; }
      return !PV.acc().some(a => a.username === name);
    },
    async finish(user, name, pass) {
      if (LIVE) {
        const upd = { data: { terms_version: TERMS_V, terms_accepted_at: new Date().toISOString() } }; if (pass) upd.password = pass;
        const { error: e1 } = await sb.auth.updateUser(upd); if (e1) throw e1;
        const { error: e2 } = await sb.from('profiles').insert({ id: user.id, username: name });
        if (e2) { if (/duplicate|unique/i.test(e2.message)) throw new Error('That username was just taken. Pick another.'); throw e2; }
        return;
      }
      const a = PV.acc(); const u = a.find(x => x.id === user.id); u.username = name; if (pass) u.pw = await sha(pass); u.terms = TERMS_V; PV.save(a);
    },
    async setPassword(pass) {
      if (LIVE) { const { error } = await sb.auth.updateUser({ password: pass }); if (error) throw error; return; }
      const s = await API.session(); const a = PV.acc(); const u = a.find(x => x.id === s.id); u.pw = await sha(pass); PV.save(a);
    },
    /* is there a finished account (with a username) for this email or username? true / false */
    async accountExists(who) {
      who = who.trim();
      if (LIVE) { const { data, error } = await sb.rpc('account_exists', { w: who.includes('@') ? who.toLowerCase() : normUser(who) }); if (error) throw error; return !!data; }
      const w = who.toLowerCase(); return PV.acc().some(a => a.username && (a.email === w || a.username === normUser(w)));
    },
    async signIn(who, pass) {
      who = who.trim();
      if (LIVE) {
        let email = who;
        if (!who.includes('@')) {
          const { data, error } = await sb.rpc('login_email', { u: normUser(who), pw: pass });
          if (error) throw error; if (!data) throw new Error('Invalid login credentials'); email = data;
        }
        const { data, error } = await sb.auth.signInWithPassword({ email: email.toLowerCase(), password: pass });
        if (error) throw error; return { id: data.user.id, email: data.user.email };
      }
      const h = await sha(pass), w = who.toLowerCase();
      const u = PV.acc().find(a => (a.email === w || a.username === normUser(w)) && a.pw === h);
      if (!u) throw new Error('Invalid login credentials');
      const s = { id: u.id, email: u.email }; ls.set('pl:pv:sess', JSON.stringify(s)); return s;
    },
    async deleteAccount(uid) {
      if (LIVE) {
        const { error } = await sb.rpc('delete_my_account'); if (error) throw error;
        try { await sb.auth.signOut({ scope: 'local' }); } catch (_) {}
        return;
      }
      PV.save(PV.acc().filter(a => a.id !== uid)); ls.del('pl:pv:data:' + uid); ls.del('pl:pv:sess');
    },
    async pushPub(uid, pub) {
      if (LIVE) { const { error } = await sb.from('profiles').update({ pub, updated_at: new Date().toISOString() }).eq('id', uid); if (error) throw error; return; }
      const a = PV.acc(); const u = a.find(x => x.id === uid); if (u) { u.pub = pub; PV.save(a); }
    },
    async riders(uid) {
      if (LIVE) { const { data, error } = await sb.from('profiles').select('id,username,pub').neq('id', uid).order('updated_at', { ascending: false }).limit(500); if (error) throw error; return data || []; }
      return PV.acc().filter(a => a.id !== uid && a.username).map(a => ({ id: a.id, username: a.username, pub: a.pub || {} }));
    },
    async signOut() { if (LIVE) { try { await sb.auth.signOut(); } catch (_) {} } else ls.del('pl:pv:sess'); },
    async pull(uid) {
      if (!LIVE) { try { return JSON.parse(ls.get('pl:pv:data:' + uid) || 'null'); } catch (_) { return null; } }
      const { data, error } = await sb.from('app_state').select('data,updated_at').eq('user_id', uid).maybeSingle();
      if (error) throw error; return data ? { data: data.data, ts: Date.parse(data.updated_at) || 0 } : null;
    },
    /* cheap check: when did any phone last save this account? (Ali 18:29Z Dec 17 ride lost between two phones) */
    async cloudTs(uid) {
      if (!LIVE) return 0;
      const { data, error } = await sb.from('app_state').select('updated_at').eq('user_id', uid).maybeSingle();
      if (error) throw error; return data ? Date.parse(data.updated_at) || 0 : 0;
    },
    async cloudRides(uid) {
      if (!LIVE) return null;
      const { data, error } = await sb.from('app_state').select('rides:data->rides,ridesGone:data->ridesGone,updated_at').eq('user_id', uid).maybeSingle();
      if (error) throw error; return data ? { rides: data.rides || [], ridesGone: data.ridesGone || [], ts: Date.parse(data.updated_at) || 0 } : null;
    },
    async push(uid, state, ts) {
      if (!LIVE) { ls.set('pl:pv:data:' + uid, JSON.stringify({ data: state, ts })); return; }
      const { error } = await sb.from('app_state').upsert({ user_id: uid, data: state, updated_at: new Date(ts).toISOString() });
      if (error) throw error;
    }
  };

  /* ---------- styles: full-screen, one question per screen (Ali 05:38Z Dec 16) ---------- */
  const css = `
  #plg{position:fixed;inset:0;z-index:400;background:#0b0b0d;color:#f4f4f6;overflow:hidden;opacity:1;transition:opacity .35s;
    font:16px/1.45 "Inter",-apple-system,"SF Pro Text",system-ui,sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:-.006em}
  #plg.pl-hide{opacity:0;pointer-events:none}
  #pldbg{position:fixed;inset:0;z-index:399;background:#0b0b0d;transition:opacity .4s}
  #pldbg.pl-hide{opacity:0;pointer-events:none}
  #pldbg .pldbg-m{position:absolute;inset:-40px;filter:blur(16px) saturate(.85);opacity:0;transition:opacity 1.4s}
  #pldbg .pldbg-m.hm-on{opacity:.75}
  #pldbg .pldbg-back{position:absolute;z-index:402;left:26px;top:22px;display:flex;align-items:center;gap:8px;height:42px;padding:0 18px 0 13px;border-radius:999px;background:rgba(26,26,30,.8);color:#fff;font:600 14.5px "Inter",system-ui,sans-serif;text-decoration:none;backdrop-filter:blur(10px)}
  #pldbg .pldbg-lock{position:absolute;right:26px;top:22px;z-index:402;display:flex;flex-direction:column;align-items:flex-end;color:#fff;font:600 14.5px "Inter",system-ui,sans-serif}
  #pldbg .pldbg-lock span{color:#9a9aa2;font-weight:400;font-size:13px}
  html.pl-desk #plg,html.pl-hand #plg{background:transparent}
  html.pl-hand,html.pl-hand body{background:transparent!important}
  html.pl-hand body>*:not(#plg){visibility:hidden!important}
  html.pl-hand #plg .pl-scr{inset:0;margin:auto;height:max-content;width:min(460px,calc(100% - 28px));max-height:calc(100% - 110px);border-radius:28px;background:rgba(14,14,16,.82);border:1px solid rgba(255,255,255,.09);box-shadow:0 40px 120px rgba(0,0,0,.6);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);padding:24px 26px 26px}
  html.pl-hand #plg .pl-body{flex:none;padding-top:12px}
  html.pl-hand #plg .pl-foot{margin-top:22px}
  @media (max-width:600px){html.pl-hand #plg .pl-scr{top:calc(70px + env(safe-area-inset-top));bottom:auto;margin:0 auto;max-height:calc(100% - 90px - env(safe-area-inset-top));padding:18px 20px 20px;border-radius:24px}html.pl-hand #plg .pl-logo{width:44px;height:44px}}
  html.pl-desk #plg .pl-scr{inset:0;margin:auto;height:max-content;width:min(500px,calc(100% - 40px));max-height:calc(100% - 120px);border-radius:30px;background:rgba(14,14,16,.9);border:1px solid rgba(255,255,255,.08);box-shadow:0 40px 120px rgba(0,0,0,.6);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);padding:28px 36px 30px}
  html.pl-desk #plg .pl-body{flex:none;padding-top:14px}
  html.pl-desk #plg .pl-foot{margin-top:26px}
  #plg .pl-scr{position:absolute;inset:0;display:flex;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch;
    padding:max(14px,env(safe-area-inset-top)) 24px max(20px,env(safe-area-inset-bottom));box-sizing:border-box}
  #plg .pl-scr>*{width:100%;max-width:420px;margin-left:auto;margin-right:auto}
  #plg .pl-in-r{animation:plInR .42s cubic-bezier(.22,1,.36,1)}
  #plg .pl-in-l{animation:plInL .42s cubic-bezier(.22,1,.36,1)}
  #plg .pl-in-u{animation:plInU .55s cubic-bezier(.22,1,.36,1)}
  @keyframes plInR{from{opacity:0;transform:translateX(42px)}to{opacity:1;transform:none}}
  @keyframes plInL{from{opacity:0;transform:translateX(-42px)}to{opacity:1;transform:none}}
  @keyframes plInU{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
  #plg .pl-top{display:flex;align-items:center;justify-content:space-between;min-height:44px;flex:none}
  #plg .pl-bk{width:42px;height:42px;border-radius:50%;border:0;background:#1a1a1e;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}
  #plg .pl-bk svg{width:20px;height:20px}
  #plg .pl-dots{display:flex;gap:6px}
  #plg .pl-dots i{width:7px;height:7px;border-radius:4px;background:#2c2c31;transition:width .3s,background .3s}
  #plg .pl-dots i.on{width:22px;background:#e8304a}
  #plg .pl-body{flex:1 0 auto;padding-top:min(5vh,40px)}
  @media (max-height:760px){#plg .pl-body{padding-top:8px}#plg .pl-logo{width:54px;height:54px;margin-bottom:18px}#plg p.pl-s{margin-bottom:18px}}
  #plg .pl-logo{width:64px;height:64px;border-radius:18px;display:block;margin:0 0 26px;background:#000}
  #plg h1{margin:0 0 8px!important;font:700 32px/1.08 "Inter",system-ui,sans-serif!important;letter-spacing:-.035em!important;text-transform:none!important;color:#fff}
  #plg p.pl-s{margin:0 0 26px;color:#9a9aa2;font-size:16.5px}
  #plg p.pl-s b{color:#f4f4f6;font-weight:600}
  #plg .pl-in{animation:plIn .42s cubic-bezier(.22,1,.36,1)}
  @keyframes plIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  #plg .pl-at{color:var(--acc,#ff3b30)}
  #plg .pl-f{margin:0 0 12px}
  #plg .pl-f>span{display:block;font-size:14px;color:#9a9aa2;margin:0 0 7px}
  #plg input.pl-i{width:100%;box-sizing:border-box;background:#1a1a1e;border:1.5px solid transparent;color:#fff;border-radius:16px;
    padding:16px 16px;font:inherit;font-size:17px;outline:none;transition:border-color .2s,background .2s;-webkit-appearance:none}
  #plg input.pl-i:focus{border-color:rgba(255,255,255,.22);background:#1e1e22}
  #plg input.pl-i.pl-bad{border-color:#e8304a}
  #plg input.pl-i::placeholder{color:#5e5e66}
  #plg .pl-rev{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .4s cubic-bezier(.22,1,.36,1),opacity .3s}
  #plg .pl-rev>div{overflow:hidden}
  #plg .pl-rev.on{grid-template-rows:1fr;opacity:1}
  #plg .pl-codes{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:9px;margin:0 0 6px}
  #plg .pl-codes b{height:62px;border-radius:16px;background:#1a1a1e;border:1.5px solid transparent;display:grid;place-items:center;
    font:700 28px/1 "Inter",system-ui,sans-serif;transition:border-color .15s,transform .15s}
  #plg .pl-codes b.cur{border-color:#e8304a}
  #plg .pl-codes b.full{transform:scale(1.02)}
  #plg .pl-codes input{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;font-size:16px;color:transparent;background:transparent;caret-color:transparent}
  #plg .pl-shake{animation:plSh .38s}
  @keyframes plSh{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}
  #plg .pl-hint{font-size:13.5px;color:#6f6f78;margin:-4px 0 12px}
  #plg .pl-hint.ok{color:#5bd46f}
  #plg .pl-hint.no{color:#ff6b6b}
  #plg .pl-er{color:#ff6b6b;font-size:14.5px;min-height:21px;margin:4px 0 2px}
  #plg .pl-ok{color:#5bd46f}
  #plg .pl-chk{display:flex;gap:12px;align-items:flex-start;margin:14px 0 4px;cursor:pointer;font-size:14.5px;color:#c4c4ca;line-height:1.45}
  #plg .pl-chk input{position:absolute;opacity:0;pointer-events:none}
  #plg .pl-chk i{flex:none;width:22px;height:22px;border-radius:7px;border:1.5px solid #4a4a52;display:grid;place-items:center;margin-top:1px;transition:background .2s,border-color .2s}
  #plg .pl-chk i svg{width:14px;height:14px;opacity:0;transition:opacity .15s}
  #plg .pl-chk input:checked+i{background:#e8304a;border-color:#e8304a}
  #plg .pl-chk input:checked+i svg{opacity:1}
  #plg .pl-chk a,#plg .pl-legal a{color:#fff;font-weight:600;text-decoration:underline;text-underline-offset:2px}
  #plg .pl-sw{display:flex;align-items:center;justify-content:space-between;margin:10px 0 0;padding:4px 2px;cursor:pointer;font-size:16px}
  #plg .pl-sw input{position:absolute;opacity:0;pointer-events:none}
  #plg .pl-sw i{width:51px;height:31px;border-radius:16px;background:#39393f;position:relative;transition:background .25s;flex:none}
  #plg .pl-sw i::after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3);transition:transform .25s cubic-bezier(.22,1,.36,1)}
  #plg .pl-sw input:checked+i{background:#e8304a}
  #plg .pl-sw input:checked+i::after{transform:translateX(20px)}
  #plg .pl-foot{flex:none;padding-top:18px}
  #plg .pl-b{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;border:0;border-radius:999px;padding:17px;font:inherit;font-weight:600;font-size:17px;
    cursor:pointer;background:#fff;color:#0b0b0d;margin:0 0 10px;transition:opacity .2s,transform .12s}
  #plg .pl-b:active{transform:scale(.98)}
  #plg .pl-b[disabled]{opacity:.45;pointer-events:none}
  #plg .pl-b.pl-g{background:#28282d;color:#f4f4f6}
  #plg .pl-b svg{width:20px;height:20px;flex:none}
  #plg .pl-or{display:flex;align-items:center;gap:12px;color:#5e5e66;font-size:13.5px;margin:6px 0 14px}
  #plg .pl-or::before,#plg .pl-or::after{content:"";flex:1;height:1px;background:rgba(255,255,255,.09)}
  #plg .pl-ln{background:none;border:0;color:#9a9aa2;font:inherit;font-size:15px;cursor:pointer;padding:10px 4px;display:block;margin:0 auto}
  #plg .pl-ln b{color:#fff;font-weight:600}
  #plg .pl-ln.sm{font-size:14px;padding:4px 0;margin:0}
  #plg .pl-legal{text-align:center;color:#5e5e66;font-size:12.5px;margin:8px 0 0;line-height:1.5}
  #plg .pl-legal a{color:#9a9aa2;font-weight:500}
  #plg .pl-pv{margin-top:10px;text-align:center;font-size:12.5px;color:#6f6f78}
  #plg .pl-pv b{color:#f2b705}
  #plm{position:fixed;inset:0;z-index:420;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px;
    font:16px/1.45 Barlow,-apple-system,system-ui,sans-serif;color:#f4f4f5;animation:plFade .2s}
  @keyframes plFade{from{opacity:0}}
  @keyframes plUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  #plm .pl-cd{max-width:360px;width:100%;background:#111114;border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:22px 20px;text-align:center;animation:plUp .3s cubic-bezier(.2,.9,.25,1)}
  #plm h3{margin:8px 0 6px;font-size:21px}
  #plm p{margin:0 0 16px;color:#a3a3ab;font-size:15px}
  #plm button{width:100%;border:0;border-radius:14px;padding:13px;font:inherit;font-weight:600;font-size:16px;background:#ff2d3d;color:#fff;cursor:pointer}
  #plm .pl-ic{font-size:40px;line-height:1}
  #plm input{width:100%;box-sizing:border-box;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:14px;padding:12px 8px;font:inherit;font-size:26px;font-weight:600;letter-spacing:.5em;text-align:center;outline:none;margin:0 0 6px}
  #plm input:focus{border-color:rgba(255,255,255,.3)}
  #plm .pl-er{color:#ff6b6b;font-size:14px;min-height:20px;margin:0 0 8px}
  #plm button.pl-g{background:rgba(255,255,255,.07);color:#f4f4f5;margin-top:8px}
  #plm button[disabled]{opacity:.5;pointer-events:none}
  .placct .pl-del{display:block;margin:12px auto 0;background:none;border:0;color:#8a8a93;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer}
  .placct{margin-top:22px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)}
  .placct .pl-who{color:#9b9ba3;font-size:14px;margin:0 0 10px}
  .placct .pl-who b{color:#f4f4f5}
  .placct .pl-web{display:block;text-align:center;text-decoration:none;margin-bottom:10px;border-radius:14px;padding:15px;background:rgba(255,255,255,.07);color:#fff;font-weight:600}
  .placct .pl-out{display:block;width:100%;border:1px solid rgba(255,90,79,.35);background:rgba(255,90,79,.08);color:#ff6b6b;border-radius:14px;padding:13px;font:inherit;font-weight:600;cursor:pointer}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- "Continue with Google / Apple" ----------
     A button shows only when that provider is switched on in Supabase (Auth > Providers), so nothing
     half-working appears before setup. ?oauth=1 shows them anyway (design preview).
     Inside the iPhone app, Google refuses sign-in from embedded web views, so the buttons stay hidden
     there until the app offers a native hand-off (window.__PLN.oauth). */
  const inApp = /PitleanApp\//.test(ua) || !!window.__PLN;
  const forceOAuth = /[?&]oauth=1\b/.test(location.search);
  let provs = null;
  const provsReady = (async () => {
    const on = { google: false, apple: false };
    if (LIVE) {
      try {
        const r = await fetch(CFG.supabaseUrl + '/auth/v1/settings', { headers: { apikey: CFG.supabaseAnonKey } });
        const j = await r.json(); on.google = !!(j.external && j.external.google); on.apple = !!(j.external && j.external.apple);
      } catch (_) {}
    }
    if (forceOAuth) { on.google = on.apple = true; }
    if (inApp && !(window.__PLN && window.__PLN.oauth)) { on.google = on.apple = false; }
    provs = on; return on;
  })();
  async function oauth(provider) {
    if (!LIVE) throw new Error('Preview mode: ' + (provider === 'google' ? 'Google' : 'Apple') + ' sign-in needs the server.');
    if (window.__PLN && window.__PLN.oauth) return window.__PLN.oauth(provider);
    ls.set('pl:keep', '1');
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
    if (error) {
      if (/not enabled|unsupported provider/i.test(error.message)) throw new Error((provider === 'google' ? 'Google' : 'Apple') + ' sign-in is not switched on yet.');
      throw error;
    }
  }

  /* ---------- gate UI ---------- */
  let gate = null, resolveReady = null, me = null;
  const ready = new Promise(r => { resolveReady = r; });
  const TERMS_V = '2026-12-16';
  const IC = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    tick: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    google: '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.77-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-3-.79-1.54.02-2.96.9-3.76 2.28-1.6 2.78-.41 6.9 1.15 9.16.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.76-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.39-.92-2.38-3.69zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.1 1.76-.96 2.8 1.01.08 2.05-.52 2.68-1.28z"/></svg>'
  };
  let lastDepth = 0;

  /* one full-screen panel: o = { step: [n, of] | null, back: fn | null, logo, body, foot } */
  function shell(o) {
    if (!gate) { gate = document.createElement('div'); gate.id = 'plg'; document.body.appendChild(gate); }
    const depth = o.depth || 0, dir = !gate.firstChild ? 'u' : depth >= lastDepth ? 'r' : 'l'; lastDepth = depth;
    const dots = o.step ? `<span class="pl-dots">${Array.from({ length: o.step[1] }, (_, i) => `<i class="${i === o.step[0] - 1 ? 'on' : ''}"></i>`).join('')}</span>` : '<span></span>';
    gate.innerHTML = `<div class="pl-scr pl-in-${dir}">
      <div class="pl-top">${o.back ? `<button class="pl-bk" id="pBack" type="button" aria-label="Back">${IC.back}</button>` : '<span></span>'}${dots}</div>
      <div class="pl-body">${o.logo ? '<img class="pl-logo" src="icons/icon-192.png" alt="Pitlean">' : ''}${o.body}</div>
      <div class="pl-foot">${o.foot}${LIVE ? '' : '<div class="pl-pv"><b>Preview mode.</b> Accounts stay in this browser until the server is connected.</div>'}</div></div>`;
    if (o.back) $('#pBack').onclick = o.back;
    const f = gate.querySelector('input:not([type=checkbox])'); if (f && o.focus !== false) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (_) {} }, isPhone ? 380 : 60);
    return gate;
  }
  const $ = s => gate.querySelector(s);
  const err = t => {
    const e = $('.pl-er'); if (e) e.textContent = t || '';
    /* fields only turn red when the details were wrong (not for a lost connection); typing clears it */
    if (t && /connection|internet|server|too many|try again later/i.test(t)) t = '';
    gate.querySelectorAll('input.pl-i').forEach(i => {
      i.classList.toggle('pl-bad', !!t && i.offsetParent !== null && i.tabIndex >= 0);
      if (!i._plBad) { i._plBad = 1; i.addEventListener('input', () => gate.querySelectorAll('input.pl-bad').forEach(x => x.classList.remove('pl-bad'))); }
    });
  };
  async function busy(btn, fn) {
    const t = btn.innerHTML; btn.disabled = true; btn.textContent = 'Please wait…'; err('');
    try { await fn(); } catch (e) { err(niceErr(e)); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } }
  }
  const onEnter = (sel, btnSel) => gate.querySelectorAll(sel).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $(btnSel).click(); } }));
  const legalLinks = `<a href="terms.html" target="_blank" rel="noopener">Terms of Service</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>`;

  function oauthBlock() {
    const p = provs || {};
    if (!p.google && !p.apple) return '';
    return `<div class="pl-or">or</div>
      ${p.apple ? `<button class="pl-b pl-g" id="pApple" type="button">${IC.apple}Continue with Apple</button>` : ''}
      ${p.google ? `<button class="pl-b pl-g" id="pGoogle" type="button">${IC.google}Continue with Google</button>` : ''}`;
  }
  function wireOAuth() {
    const g = $('#pGoogle'), a = $('#pApple');
    if (g) g.onclick = e => busy(g, () => oauth('google'));
    if (a) a.onclick = e => busy(a, () => oauth('apple'));
  }

  /* ---- sign up 1/3: "Let's get started" — email ---- */
  function vStart(pre, note) {
    shell({ step: [1, 3], logo: 1, depth: 0, focus: false,
      body: `<h1 id="pH">Let's get started</h1><p class="pl-s" id="pSub">What's your email?</p>
        <div class="pl-f"><input class="pl-i" id="pE" type="text" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="you@example.com" value="${esc(pre || '')}"></div>
        <div class="pl-rev" id="pPw"><div>
          <div class="pl-f" style="margin-top:4px"><span>Password</span><input class="pl-i" id="pP" type="password" autocomplete="current-password" placeholder="Your password" tabindex="-1"></div>
          <button class="pl-ln sm" id="pFg" type="button" style="margin-left:auto">Forgot password?</button>
          <label class="pl-sw"><span>Keep me signed in</span><input type="checkbox" id="pK" checked><i></i></label>
        </div></div>
        <div class="pl-er">${note ? '<span class="pl-ok">' + esc(note) + '</span>' : ''}</div>`,
      foot: `<button class="pl-b" id="pS" type="button">Continue</button>
        <div id="pOA">${oauthBlock()}</div>
        <button class="pl-ln" id="pHave" type="button">Already have an account? <b>Sign in</b></button>
        <p class="pl-legal" id="pLeg">By continuing you agree to our ${legalLinks}.</p>` });
    wireOAuth();
    if (!provs) provsReady.then(() => { const box = gate && gate.querySelector('#pOA'); if (box && !box.innerHTML.trim()) { box.innerHTML = oauthBlock(); wireOAuth(); } });
    $('#pHave').onclick = () => vSignIn();
    const E = $('#pE'), P = $('#pP'), rev = $('#pPw'), H = $('#pH'), SUB = $('#pSub');
    const dots = gate.querySelector('.pl-top > :last-child');
    /* someone we already know typed their email or username here: welcome them back on this same screen and open the password box */
    let known = '';
    const swap = (el, html) => { if (el.innerHTML === html) return; el.classList.remove('pl-in'); void el.offsetWidth; el.innerHTML = html; el.classList.add('pl-in'); };
    const greet = w => {
      known = w;
      swap(H, 'Welcome back' + (w.includes('@') ? '' : ', <span class="pl-at">@' + esc(normUser(w)) + '</span>'));
      swap(SUB, 'Enter your password below.');
      rev.classList.add('on'); P.tabIndex = 0; $('#pHave').style.display = 'none'; $('#pLeg').style.display = 'none'; if (dots) dots.style.visibility = 'hidden';
      setTimeout(() => { try { P.focus({ preventScroll: true }); } catch (_) {} }, 60);
    };
    const ungreet = () => {
      if (!known) return; known = '';
      swap(H, "Let's get started"); swap(SUB, "What's your email?");
      rev.classList.remove('on'); P.tabIndex = -1; P.value = ''; $('#pHave').style.display = ''; $('#pLeg').style.display = ''; if (dots) dots.style.visibility = '';
    };
    E.addEventListener('input', () => { if (known && E.value.trim().toLowerCase() !== known.toLowerCase()) ungreet(); });
    $('#pFg').onclick = () => vReset(known.includes('@') ? known : '');
    onEnter('#pE', '#pS'); onEnter('#pP', '#pS');
    $('#pS').onclick = e => busy(e.currentTarget, async () => {
      const w = E.value.trim();
      if (known) {
        const p = P.value;
        if (!p) { P.focus(); throw new Error('Enter your password.'); }
        ls.set('pl:keep', $('#pK').checked ? '1' : '0');
        const user = await API.signIn(w, p);
        const prof = await API.profile(user.id);
        if (prof && prof.username) return enter(user, prof.username);
        return vUser(user);
      }
      const email = w.toLowerCase(), isEmail = w.includes('@');
      if (isEmail && !EMAIL_RE.test(email)) throw new Error('Kindly enter a valid email.');
      if (!isEmail && !USER_RE.test(normUser(w))) throw new Error('Kindly enter a valid email.');
      let has = null; try { has = await API.accountExists(w); } catch (_) {}
      if (has) return greet(w);
      if (!isEmail) throw new Error(has === null ? "Couldn't check that username. Check your connection, or enter your email." : 'Kindly enter a valid email.');
      const shown = await API.sendCode(email, true);
      vCode('signup', email, shown);
    });
  }

  /* ---- reset password 1/3: email ---- */
  function vReset(pre) {
    shell({ step: [1, 3], back: () => vSignIn(pre), depth: 1,
      body: `<h1>Reset password</h1><p class="pl-s">What's the email on your account? We'll send you a code.</p>
        <div class="pl-f"><input class="pl-i" id="pE" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" value="${esc(pre || '')}"></div>
        <div class="pl-er"></div>`,
      foot: `<button class="pl-b" id="pS" type="button">Send code</button>` });
    onEnter('#pE', '#pS');
    $('#pS').onclick = e => busy(e.currentTarget, async () => {
      const email = $('#pE').value.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address.');
      const shown = await API.sendCode(email, false);
      vCode('reset', email, shown);
    });
  }

  /* ---- 2/3: enter the 6-digit code ---- */
  function vCode(mode, email, shown) {
    const reset = mode === 'reset';
    shell({ step: [2, 3], back: () => reset ? vReset(email) : vStart(email), depth: 2,
      body: `<h1>Enter the code</h1><p class="pl-s">We sent a 6-digit code to <b>${esc(email)}</b>.</p>
        ${shown ? `<p class="pl-hint">Preview mode: your code is <b class="pl-ok">${shown}</b></p>` : ''}
        <div class="pl-codes" id="pCs">${'<b></b>'.repeat(6)}<input id="pC" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" aria-label="6-digit code"></div>
        <div class="pl-er"></div>
        <button class="pl-ln sm" id="pR" type="button"></button>`,
      foot: `<button class="pl-b" id="pV" type="button">Continue</button>
        <button class="pl-ln" id="pBk" type="button">Use a different email</button>` });
    const c = $('#pC'), boxes = [...gate.querySelectorAll('#pCs b')];
    const paint = () => { const v = c.value; boxes.forEach((b, i) => { b.textContent = v[i] || ''; b.classList.toggle('full', !!v[i]); b.classList.toggle('cur', document.activeElement === c && i === Math.min(v.length, 5)); }); };
    c.addEventListener('input', () => { c.value = c.value.replace(/\D/g, '').slice(0, 6); paint(); err(''); if (c.value.length === 6) $('#pV').click(); });
    c.addEventListener('focus', paint); c.addEventListener('blur', paint); paint();
    $('#pBk').onclick = () => reset ? vReset(email) : vStart(email);
    /* resend with a 30 s wait */
    const r = $('#pR'); let left = 30, tm = 0;
    const tick = () => { if (!r.isConnected) return clearInterval(tm); if (left > 0) { r.innerHTML = `Send a new code in ${left--}s`; r.disabled = true; } else { clearInterval(tm); r.disabled = false; r.innerHTML = "Didn't get it? <b>Send again</b>"; } };
    tick(); tm = setInterval(tick, 1000);
    r.onclick = () => busy(r, async () => {
      const s = await API.sendCode(email, !reset);
      if (s) return vCode(mode, email, s);
      const h = $('.pl-er'); h.innerHTML = '<span class="pl-ok">New code sent.</span>'; left = 30; tm = setInterval(tick, 1000);
    });
    $('#pV').onclick = e => busy(e.currentTarget, async () => {
      if (c.value.length !== 6) { $('#pCs').classList.remove('pl-shake'); void c.offsetWidth; $('#pCs').classList.add('pl-shake'); throw new Error('Enter the 6 digits from the email.'); }
      if (vCode.busy) return; vCode.busy = true;
      let user;
      try { user = await API.verifyCode(email, c.value); }
      catch (x) { const s = await API.session().catch(() => null); if (s && s.email === email) user = s; else { c.value = ''; paint(); throw x; } }
      finally { vCode.busy = false; }
      if (reset) return vNewPass(user);
      const prof = await API.profile(user.id);
      if (prof && prof.username) return enter(user, prof.username);
      vUser(user);
    });
  }

  /* ---- sign up 3/3: username, password, confirm, terms ---- */
  function vUser(user) {
    const social = !!(user && user.provider && user.provider !== 'email');
    shell({ step: social ? null : [3, 3], depth: 3,
      back: async () => { await API.signOut(); vStart(); },
      body: `<h1>${social ? 'Pick a username' : 'Create your account'}</h1>
        <p class="pl-s">${social ? 'This is how other riders see you.' : 'Your username is how other riders see you. You can sign in with it too.'}</p>
        <div class="pl-f"><span>Username</span><input class="pl-i" id="pU" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="e.g. desert.rider"></div>
        <p class="pl-hint" id="pUh">3 to 20 characters: letters, numbers, dot or underscore.</p>
        ${social ? '' : `<div class="pl-f"><span>Password</span><input class="pl-i" id="pP" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
        <div class="pl-f"><span>Confirm password</span><input class="pl-i" id="pP2" type="password" autocomplete="new-password" placeholder="Type it again"></div>`}
        <label class="pl-chk"><input type="checkbox" id="pT"><i>${IC.tick}</i><span>I agree to the ${legalLinks}, and I'm 16 or older.</span></label>
        <label class="pl-chk"><input type="checkbox" id="pT2"><i>${IC.tick}</i><span>I'll follow traffic laws when riding and won't post abusive or objectionable content.</span></label>
        <div class="pl-er"></div>`,
      foot: `<button class="pl-b" id="pF" type="button">Create account</button>` });
    const u = $('#pU'), h = $('#pUh'), btn = $('#pF'); let t = 0;
    const can = () => { btn.disabled = !($('#pT').checked && $('#pT2').checked); };
    $('#pT').onchange = can; $('#pT2').onchange = can; can();
    u.addEventListener('input', () => {
      u.value = u.value.toLowerCase().replace(/[^a-z0-9_.]/g, '');
      clearTimeout(t); const v = u.value;
      if (!USER_RE.test(v)) { h.className = 'pl-hint'; h.textContent = '3 to 20 characters: letters, numbers, dot or underscore.'; return; }
      t = setTimeout(async () => { try { const ok = await API.usernameFree(v); if (u.value !== v) return; h.className = 'pl-hint ' + (ok ? 'ok' : 'no'); h.textContent = ok ? '@' + v + ' is free' : '@' + v + ' is taken'; } catch (_) {} }, 350);
    });
    onEnter(social ? '#pU' : '#pP2', '#pF');
    btn.onclick = e => busy(e.currentTarget, async () => {
      const name = normUser(u.value);
      if (!USER_RE.test(name)) throw new Error('Usernames are 3 to 20 characters: letters, numbers, dot or underscore.');
      let p = null;
      if (!social) {
        p = $('#pP').value;
        if (p.length < 8) throw new Error('Use at least 8 characters for the password.');
        if (p !== $('#pP2').value) throw new Error('The passwords do not match.');
      }
      if (!$('#pT').checked || !$('#pT2').checked) throw new Error('Tick both boxes to create your account.');
      if (!(await API.usernameFree(name))) throw new Error('@' + name + ' is taken. Pick another.');
      await API.finish(user, name, p);
      ls.set('pl:keep', '1');
      enter(user, name, true);
    });
  }

  /* ---- reset 3/3: new password ---- */
  function vNewPass(user) {
    shell({ step: [3, 3], depth: 3, back: async () => { await API.signOut(); vSignIn(); },
      body: `<h1>New password</h1><p class="pl-s">Choose a new password for <b>${esc(user.email)}</b>.</p>
        <div class="pl-f"><span>New password</span><input class="pl-i" id="pP" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
        <div class="pl-f"><span>Confirm password</span><input class="pl-i" id="pP2" type="password" autocomplete="new-password" placeholder="Type it again"></div>
        <div class="pl-er"></div>`,
      foot: `<button class="pl-b" id="pF" type="button">Save and sign in</button>` });
    onEnter('#pP2', '#pF');
    $('#pF').onclick = e => busy(e.currentTarget, async () => {
      const p = $('#pP').value; if (p.length < 8) throw new Error('Use at least 8 characters for the password.');
      if (p !== $('#pP2').value) throw new Error('The passwords do not match.');
      await API.setPassword(p);
      const prof = await API.profile(user.id);
      if (prof && prof.username) return enter(user, prof.username);
      vUser(user);
    });
  }

  /* ---- sign in: username or email, then the password field slides in below ---- */
  function vSignIn(pre) {
    shell({ back: () => vStart(), depth: 1, focus: !pre,
      body: `<h1 id="pH">Sign in</h1><p class="pl-s" id="pSub">Enter your username or email.</p>
        <div class="pl-f"><span>Username or email</span><input class="pl-i" id="pW" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="desert.rider or you@example.com" value="${esc(pre || '')}"></div>
        <div class="pl-rev" id="pPw"><div>
          <div class="pl-f" style="margin-top:4px"><span>Password</span><input class="pl-i" id="pP" type="password" autocomplete="current-password" placeholder="Your password" tabindex="-1"></div>
          <button class="pl-ln sm" id="pFg" type="button" style="margin-left:auto">Forgot password?</button>
          <label class="pl-sw"><span>Keep me signed in</span><input type="checkbox" id="pK" checked><i></i></label>
        </div></div>
        <div class="pl-er"></div>`,
      foot: `<button class="pl-b" id="pI" type="button">Continue</button>
        <div id="pOA">${oauthBlock()}</div>
        <button class="pl-ln" id="pNw" type="button">New here? <b>Create account</b></button>` });
    wireOAuth();
    if (!provs) provsReady.then(() => { const box = gate && gate.querySelector('#pOA'); if (box && !box.innerHTML.trim()) { box.innerHTML = oauthBlock(); wireOAuth(); } });
    const W = $('#pW'), P = $('#pP'), rev = $('#pPw'), H = $('#pH'), SUB = $('#pSub');
    const open = () => { if (rev.classList.contains('on')) return; rev.classList.add('on'); P.tabIndex = 0; setTimeout(() => { try { P.focus({ preventScroll: true }); } catch (_) {} }, 60); };
    /* known = the username/email we already checked and found an account for */
    let known = '';
    const swap = (el, html) => { if (el.innerHTML === html) return; el.classList.remove('pl-in'); void el.offsetWidth; el.innerHTML = html; el.classList.add('pl-in'); };
    const greet = w => {
      known = w;
      swap(H, 'Welcome back' + (w.includes('@') ? '' : ', <span class="pl-at">@' + esc(normUser(w)) + '</span>'));
      swap(SUB, 'Enter your password below.');
      open();
    };
    const ungreet = () => { if (!known) return; known = ''; swap(H, 'Sign in'); swap(SUB, 'Enter your username or email.'); rev.classList.remove('on'); P.tabIndex = -1; };
    /* changing the username/email after it was recognised asks again */
    W.addEventListener('input', () => { if (known && W.value.trim().toLowerCase() !== known.toLowerCase()) ungreet(); });
    /* check the account; returns true when it exists. Unknown: email -> sign-up with it, username -> ask for an email */
    async function check(w) {
      if (known && known.toLowerCase() === w.toLowerCase()) return true;
      if (w.includes('@') && !EMAIL_RE.test(w.toLowerCase())) throw new Error('Kindly enter a valid email.');
      let ok;
      try { ok = await API.accountExists(w); } catch (_) { ok = null; }
      if (ok === null) { open(); return true; }   /* couldn't check (offline / old server): just ask for the password */
      if (ok) { greet(w); return 'new'; }
      if (w.includes('@')) { vStart(w.toLowerCase(), 'No account uses this email yet. Tap Continue to sign up.'); return false; }
      W.focus(); throw new Error("We couldn't find that username. Kindly enter a valid email to sign up.");
    }
    if (pre) { if (pre.includes('@') || USER_RE.test(normUser(pre))) check(pre).catch(e => err(niceErr(e))); else open(); }
    $('#pFg').onclick = () => { const w = W.value.trim(); vReset(w.includes('@') ? w : ''); };
    $('#pNw').onclick = () => vStart();
    W.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#pI').click(); } });
    P.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#pI').click(); } });
    /* password managers fill both at once: show the field as soon as it has a value */
    P.addEventListener('input', open);
    $('#pI').onclick = e => busy(e.currentTarget, async () => {
      const w = W.value.trim();
      if (!w) throw new Error('Enter your username or email.');
      const c = await check(w);
      if (!c) return;
      if (c === 'new' && !P.value) return;   /* just recognised: let them type the password */
      const p = P.value;
      if (!p) { P.focus(); throw new Error('Enter your password.'); }
      ls.set('pl:keep', $('#pK').checked ? '1' : '0');
      const user = await API.signIn(w, p);
      const prof = await API.profile(user.id);
      if (prof && prof.username) return enter(user, prof.username);
      vUser(user);
    });
  }

  /* ---------- after sign-in: load this account's data, then let the app boot ---------- */
  async function enter(user, username, isNew) {
    me = { id: user.id, email: user.email, username };
    ls.set(K_USER, JSON.stringify(me));
    const localOwner = ls.get(K_UID), localTs = +(ls.get(K_TS) || 0), hasLocal = !!ls.get(KEY);
    let cloud = null; try { cloud = await within(API.pull(user.id), navigator.onLine === false ? 1 : 6000); } catch (_) {}
    if (cloud && cloud.data && (localOwner !== user.id || !hasLocal || cloud.ts > localTs)) {
      /* another phone saved later: take its copy, but keep every ride only this phone has (never lose a ride) */
      let add = 0;
      if (localOwner === user.id && hasLocal) try { add = mergeRides(cloud.data, JSON.parse(ls.get(KEY) || 'null')); } catch (_) {}
      ls.set(KEY, JSON.stringify(cloud.data)); ls.set(K_TS, String(add ? Date.now() : cloud.ts));
    } else if (!cloud && (localOwner !== user.id || !hasLocal)) {
      ls.del(KEY); ls.set(K_FRESH, username);
    }
    ls.set(K_UID, user.id); ls.set('pl:seen', '1');
    try { sessionStorage.setItem('pl:alive', '1'); } catch (_) {}
    if (gate) { gate.classList.add('pl-hide'); setTimeout(() => { gate && gate.remove(); gate = null; }, 380); }
    deskBgOff();
    if (HANDG) { toSite({ pl: 'authed' }); setTimeout(() => document.documentElement.classList.remove('pl-hand'), 400); }
    /* the cloud copy is newer or equal: nothing on this phone is waiting */
    if (cloud) cloudSeen = cloud.ts;
    if (cloud && cloud.ts >= +(ls.get(K_TS) || 0)) ls.set(K_SYNCED, String(cloud.ts));
    resolveReady(me);
    setTimeout(resumeUnsynced, 1500);
  }

  /* ---------- sync: the app calls PL.sync(S) after every save ----------
     Offline (Ali 16:03Z Dec 16): every change is saved on the phone first; 'pl:synced' = the newest change
     the server has. Anything newer waits and is sent as soon as the connection is back. PL.syncInfo() and the
     'pl:sync' event drive the online/offline + synced/unsynced indicator (pl/netsync.js). */
  const K_SYNCED = 'pl:synced';
  let syncT = 0, pending = null, syncing = false, netFail = false, cloudSeen = 0;
  /* Rides from every phone are kept (Ali 18:29Z Dec 17: a long ride vanished because his second phone uploaded
     its older copy over it). Each phone uploads its whole copy, so before uploading we fetch the rides the server
     has and add any this phone is missing. A ride deleted on purpose is remembered in S.ridesGone so it stays gone.
     Returns how many rides changed in `into`. */
  function mergeRides(into, from) {
    if (!into || !from || !Array.isArray(from.rides)) return 0;
    const gone = new Set([...(Array.isArray(into.ridesGone) ? into.ridesGone : []), ...(Array.isArray(from.ridesGone) ? from.ridesGone : [])]);
    const goneN = Array.isArray(into.ridesGone) ? into.ridesGone.length : 0;
    if (gone.size) into.ridesGone = [...gone].slice(-1000);
    const mine = Array.isArray(into.rides) ? into.rides.slice() : [];
    const at = new Map(mine.map((r, i) => [r && r.id, i]));
    let n = 0;
    for (const r of from.rides) {
      if (!r || !r.id || r.demo === 1 || r.sample || gone.has(r.id)) continue;
      if (!at.has(r.id)) { at.set(r.id, mine.length); mine.push(r); n++; }
      else { const i = at.get(r.id), h = mine[i]; if ((+r.secs || 0) > (+(h && h.secs) || 0)) { mine[i] = r; n++; } }
    }
    const kept = mine.filter(r => !(r && gone.has(r.id)));
    n += mine.length - kept.length;
    if (n) { kept.sort((a, b) => (+(a && a.t0) || 0) - (+(b && b.t0) || 0)); into.rides = kept; }
    return n || (into.ridesGone && into.ridesGone.length !== goneN ? 1 : 0);
  }
  /* fetch the server's rides when another phone saved since we last looked; merge them into S */
  async function pullRides(S) {
    if (!me || !LIVE || !S) return 0;
    const ts = await within(API.cloudTs(me.id), 6000);
    if (!ts || ts === cloudSeen) return 0;
    const c = await within(API.cloudRides(me.id), 15000);
    if (!c) return 0;
    const n = mergeRides(S, c); cloudSeen = c.ts;
    if (n) try { window.dispatchEvent(new CustomEvent('pl:merged', { detail: { n } })); } catch (_) {}
    return n;
  }
  const online = () => navigator.onLine !== false && !netFail;
  function syncInfo() {
    const local = +(ls.get(K_TS) || 0), done = +(ls.get(K_SYNCED) || 0);
    return { online: online(), unsynced: !!me && LIVE && (!!pending || local > done), syncing, last: done, live: LIVE, signedIn: !!me };
  }
  function syncEmit() { try { window.dispatchEvent(new CustomEvent('pl:sync', { detail: syncInfo() })); } catch (_) {} }
  function sync(S) {
    if (!me) return;
    const ts = Date.now(); ls.set(K_TS, String(ts));
    pending = { S, ts }; clearTimeout(syncT);
    syncT = setTimeout(flush, 2500);
    syncEmit();
  }
  /* changes made offline in an earlier launch: send the phone's copy */
  function resumeUnsynced() {
    if (!me || !LIVE || pending) return;
    const local = +(ls.get(K_TS) || 0), done = +(ls.get(K_SYNCED) || 0);
    if (local <= done || ls.get(K_UID) !== me.id) return;
    try { const S = JSON.parse(ls.get(KEY) || 'null'); if (S) { pending = { S, ts: local }; clearTimeout(syncT); syncT = setTimeout(flush, 1200); } } catch (_) {}
    syncEmit();
  }
  window.addEventListener('online', () => { netFail = false; syncEmit(); resumeUnsynced(); if (pending) { clearTimeout(syncT); syncT = setTimeout(flush, 600); } });
  window.addEventListener('offline', syncEmit);
  const COLORS = ['#e23b2e', '#3fbf5f', '#3a7bd5', '#d9822b', '#9b59b6', '#16a6b6', '#e84393', '#c8a400'];
  function pubOf(S) {
    const rides = (S.rides || []).filter(r => !r.sample), now = Date.now(), day = new Date().toDateString();
    const km = rides.reduce((a, r) => a + (+r.km || 0), 0);
    return {
      name: (S.me && S.me.name) || '', city: (S.me && S.me.city) || '', ig: (S.me && S.me.instagram) || '',
      bikes: (S.bikes || []).filter(b => !b.sample).map(b => b.name || [b.make, b.model].filter(Boolean).join(' ')).filter(Boolean).slice(0, 6),
      km: Math.round(km), rides: rides.length,
      lean: Math.round(Math.max(0, ...rides.map(r => Math.max(+r.leanL || 0, +r.leanR || 0)))),
      wk: Math.round(rides.filter(r => now - r.t0 < 7 * 864e5).reduce((a, r) => a + (+r.km || 0), 0)),
      today: Math.round(rides.filter(r => new Date(r.t0).toDateString() === day).reduce((a, r) => a + (+r.km || 0), 0) * 10) / 10,
      ...(window.PLS ? PLS.pubExtra(S) : {})
    };
  }
  let lastPub = '';
  async function riders() {
    if (!me) return [];
    const L = await API.riders(me.id);
    return L.map((x, i) => {
      const p = x.pub || {}, h = x.username;
      let c = 0; for (const ch of x.id) c = (c * 31 + ch.charCodeAt(0)) >>> 0;
      return { id: x.id, real: 1, name: p.name || h, handle: h, city: p.city || '', ig: p.ig || '', bikes: Array.isArray(p.bikes) ? p.bikes : [],
        top: 0, lean: +p.lean || 0, km: +p.km || 0, rides: +p.rides || 0, place: '', wk: +p.wk || 0, today: +p.today || 0,
        color: COLORS[c % COLORS.length], avatar: 'avatar/default.webp', ...(window.PLS ? PLS.riderExtra(p) : {}) };
    });
  }
  async function flush() {
    clearTimeout(syncT); if (!pending || !me || syncing) return;
    if (navigator.onLine === false) { syncEmit(); return; }       /* waits for the 'online' event */
    const p = pending; pending = null; syncing = true; syncEmit();
    let ok = false;
    try { await pullRides(p.S); await API.push(me.id, p.S, p.ts); cloudSeen = Date.parse(new Date(p.ts).toISOString()); ok = true; netFail = false; if (p.ts > +(ls.get(K_SYNCED) || 0)) ls.set(K_SYNCED, String(p.ts)); }
    catch (e) { pending = pending || p; netFail = /fetch|network|load failed|timed? ?out/i.test(String(e && (e.message || e))); syncT = setTimeout(flush, 15000); }
    syncing = false; syncEmit();
    if (ok) try { const pub = pubOf(p.S), k = JSON.stringify(pub); if (k !== lastPub) { await API.pushPub(me.id, pub); lastPub = k; } } catch (_) {}
    if (ok) try { window.PLR && PLR.publish(p.S); } catch (_) {}
    if (pending && ok) { clearTimeout(syncT); syncT = setTimeout(flush, 800); }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    /* back on screen: pick up rides another phone saved meanwhile */
    else if (me && LIVE && online()) try { window.dispatchEvent(new CustomEvent('pl:pullrides')); } catch (_) {}
  });
  window.addEventListener('pagehide', flush);

  async function signOut() {
    await flush();
    await API.signOut();
    [KEY, K_UID, K_TS, K_FRESH, K_USER, 'pl:synced'].forEach(ls.del);
    location.reload();
  }

  /* ---------- "riding is on your phone" popup ---------- */
  function noRide(what) {
    if (document.getElementById('plm')) return;
    const m = document.createElement('div'); m.id = 'plm';
    m.innerHTML = `<div class="pl-cd"><div class="pl-ic">📱</div><h3>${esc(what || 'Riding')} is on your phone</h3>
      <p>Open <b>${esc(location.host || 'pitlean.com')}</b> in Safari on your iPhone (or Chrome on Android) to ride and test the sensors. You can do everything else here.</p>
      <button type="button">Got it</button></div>`;
    m.addEventListener('click', e => { if (e.target === m || e.target.tagName === 'BUTTON') m.remove(); });
    document.body.appendChild(m);
  }

  /* ---------- account block for Profile and Settings ---------- */
  /* "Back to pitlean.com" (Ali 08:46Z Dec 17): in a browser only, never inside the iPhone app or a home-screen app */
  function webBack() { try { return !/PitleanApp/i.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone; } catch (_) { return false; } }
  function acctHTML() {
    if (!me) return '';
    return `<div class="placct"><p class="pl-sync" data-pl-sync></p><p class="pl-who">Signed in as <b>@${esc(me.username)}</b>${me.email ? ' · ' + esc(me.email) : ''}</p>
      ${webBack() ? '<a class="pl-web" href="/" target="_top">Back to pitlean.com</a>' : ''}
      <button class="pl-out" type="button" data-pl-out>Sign out</button>
      <button class="pl-del" type="button" data-pl-del>Delete account</button></div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-pl-out]');
    if (b) { e.preventDefault(); b.disabled = true; b.textContent = 'Signing out…'; signOut(); }
  });

  /* ---------- delete account: confirmed with a fresh email code ---------- */
  function delModal(inner) {
    let m = document.getElementById('plm');
    if (!m) { m = document.createElement('div'); m.id = 'plm'; document.body.appendChild(m); }
    m.innerHTML = `<div class="pl-cd">${inner}</div>`;
    m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) m.remove(); };
    return m;
  }
  function openDelete() {
    if (!me) return;
    const m = delModal(`<div class="pl-ic">⚠️</div><h3>Delete your account?</h3>
      <p>This permanently deletes <b>@${esc(me.username)}</b> with your garage, rides, photos and settings. It can't be undone.</p>
      <p>To confirm, we'll email a 6-digit code to <b>${esc(me.email || '')}</b>.</p>
      <div class="pl-er"></div><button type="button" id="pdS">Send code</button><button type="button" class="pl-g" data-x>Cancel</button>`);
    m.querySelector('#pdS').onclick = async e => {
      const b = e.target; b.disabled = true; b.textContent = 'Sending…';
      try { const shown = await API.sendCode(me.email, false); delCode(shown); }
      catch (x) { m.querySelector('.pl-er').textContent = niceErr(x); b.disabled = false; b.textContent = 'Send code'; }
    };
  }
  function delCode(shown) {
    const m = delModal(`<h3>Enter the code</h3><p>We sent a 6-digit code to <b>${esc(me.email || '')}</b>.${shown ? ` Preview mode: your code is <b style="color:#5bd46f">${shown}</b>` : ''}</p>
      <input id="pdC" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*">
      <div class="pl-er"></div><button type="button" id="pdD">Delete my account</button><button type="button" class="pl-g" data-x>Cancel</button>`);
    const c = m.querySelector('#pdC'), er = m.querySelector('.pl-er'), d = m.querySelector('#pdD');
    c.addEventListener('input', () => { c.value = c.value.replace(/\D/g, '').slice(0, 6); });
    if (!isPhone) setTimeout(() => c.focus(), 60);
    d.onclick = async () => {
      if (c.value.length !== 6) { er.textContent = 'Enter the 6 digits from the email.'; return; }
      d.disabled = true; d.textContent = 'Deleting…'; er.textContent = '';
      try {
        await API.verifyCode(me.email, c.value);
        await API.deleteAccount(me.id);
        clearTimeout(syncT); pending = null;
        [KEY, K_UID, K_TS, K_FRESH, K_USER, 'pl:synced'].forEach(ls.del);
        delModal(`<div class="pl-ic">✓</div><h3>Account deleted</h3><p>Your account and all its data are gone.</p><button type="button" data-x>OK</button>`);
        me = null; setTimeout(() => location.reload(), 1600);
      } catch (x) { er.textContent = niceErr(x); d.disabled = false; d.textContent = 'Delete my account'; }
    };
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-pl-del]');
    if (b) { e.preventDefault(); openDelete(); }
  });

  /* fresh account: the app asks for this once at boot */
  function takeFresh() { const f = ls.get(K_FRESH); if (f) ls.del(K_FRESH); return f; }

  /* ---- change username, at most once every 30 days (Ali 06:35Z). The server enforces it (trigger limit_username_change on profiles) ---- */
  const DAY = 864e5, GAP = 30 * DAY;
  async function unameInfo() {
    if (!me) return { next: 0 };
    if (LIVE) { try { const { data } = await sb.from('profiles').select('username_changed_at').eq('id', me.id).maybeSingle(); const t = data && data.username_changed_at ? Date.parse(data.username_changed_at) : 0; return { last: t, next: t ? t + GAP : 0 }; } catch (_) { return { next: 0 }; } }
    const a = PV.acc().find(x => x.id === me.id); const t = (a && a.unameAt) || 0; return { last: t, next: t ? t + GAP : 0 };
  }
  async function changeUsername(raw) {
    const name = normUser(raw);
    if (!me) throw new Error('Sign in first.');
    if (name === me.username) throw new Error('That is already your username.');
    if (!USER_RE.test(name)) throw new Error('Usernames are 3 to 20 characters: letters, numbers, dot or underscore.');
    const inf = await unameInfo(); if (inf.next && inf.next > Date.now()) throw new Error('You can change your username again on ' + new Date(inf.next).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) + '.');
    if (!(await API.usernameFree(name))) throw new Error('@' + name + ' is taken. Pick another.');
    if (LIVE) {
      const { error } = await sb.from('profiles').update({ username: name }).eq('id', me.id);
      if (error) {
        const m = String(error.message || ''); const t = m.match(/username_change_too_soon:(\S+)/);
        if (t) throw new Error('You can change your username again on ' + new Date(t[1]).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) + '.');
        if (/duplicate|unique/i.test(m)) throw new Error('@' + name + ' was just taken. Pick another.');
        if (/reserved/i.test(m)) throw new Error('That username is reserved.');
        throw error;
      }
    } else { const a = PV.acc(); const u = a.find(x => x.id === me.id); if (u) { u.username = name; u.unameAt = Date.now(); PV.save(a); } }
    me = { ...me, username: name }; ls.set(K_USER, JSON.stringify(me));
    return name;
  }

  /* ---- website map button (Ali 20:56Z Dec 17): the site builds its globe, blurs it, and shows this sign-in on top of it
     from a hidden frame (?hand=lng,lat). The frame stays see-through; once signed in the site zooms in and reveals the app ---- */
  const HANDG = (() => { try { return window.parent !== window && /[?&]hand=/.test(location.search); } catch (_) { return false; } })();
  function toSite(m) { try { parent.postMessage(m, location.origin); } catch (_) {} }
  /* ---- computers (website, Ali 07:57Z Dec 16): the live map sits blurred behind sign-in, with a way back to the website ---- */
  let dbg = null;
  function deskBg() {
    if (isPhone || dbg || /PitleanApp/.test(ua)) return;
    document.documentElement.classList.add('pl-desk');
    dbg = document.createElement('div'); dbg.id = 'pldbg';
    dbg.innerHTML = '<div class="pldbg-m"></div><a class="pldbg-back" href="/"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>Pitlean.com</a><div class="pldbg-lock"><b>Live map locked</b><span>Sign in to watch riders as a spectator</span></div>';
    document.body.appendChild(dbg);
    dbg.querySelector('.pldbg-back').onclick = () => { try { sessionStorage.setItem('pl:site:open', '1'); } catch (_) {} };
    const s = document.createElement('script'); s.src = '/site/heromap.js?v=2';
    s.onload = () => { try { dbg && (dbg._m = window.PLHero.mount(dbg.querySelector('.pldbg-m'), { tour: true, live: true })); } catch (_) {} };
    document.head.appendChild(s);
  }
  function deskBgOff() {
    if (!dbg) return; const d = dbg; dbg = null; d.classList.add('pl-hide');
    setTimeout(() => { try { d._m && d._m.stop(); } catch (_) {} d.remove(); document.documentElement.classList.remove('pl-desk'); }, 420);
  }
  window.PL = { client: LIVE ? sb : null, ready, pullRides, mergeRides, riders, canRide, noRide, sync, flush, syncInfo, signOut, acctHTML, takeFresh, live: LIVE, unameInfo, changeUsername, usernameFree: n => API.usernameFree(normUser(n)), get user() { return me; } };

  /* ---------- start ---------- */
  async function start() {
    try {
      let s = await API.session();
      /* "Keep me signed in" was off: a new app launch / browser session starts signed out */
      let alive = false; try { alive = !!sessionStorage.getItem('pl:alive'); } catch (_) {}
      if (s && ls.get('pl:keep') === '0' && !alive) { await API.signOut(); [KEY, K_UID, K_TS, K_FRESH, K_USER, 'pl:synced'].forEach(ls.del); s = null; }
      if (s) {
        let prof = null; try { prof = await within(API.profile(s.id), navigator.onLine === false ? 1 : 6000); } catch (_) {
          /* offline: trust the last signed-in user on this device */
          try { const u = JSON.parse(ls.get(K_USER) || 'null'); if (u && u.id === s.id) prof = { username: u.username }; } catch (_) {}
        }
        if (prof && prof.username) return enter(s, prof.username);
        return vUser(s);
      }
    } catch (_) {}
    /* first launch on this device: sign-up first; after that, sign-in first. The website's buttons ask for one (?join=1 / ?signin=1) */
    if (HANDG) { document.documentElement.classList.add('pl-hand'); setTimeout(() => toSite({ pl: 'gate' }), 0); } else deskBg();
    const q = location.search;
    if (/[?&]join=1\b/.test(q)) vStart(); else if (/[?&]signin=1\b/.test(q) || ls.get('pl:seen')) vSignIn(); else vStart();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

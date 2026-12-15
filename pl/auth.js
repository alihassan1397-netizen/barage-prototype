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

  /* ---------- tiny helpers ---------- */
  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} },
    del: k => { try { localStorage.removeItem(k); } catch (_) {} }
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
      if (LIVE) { const { data } = await sb.auth.getSession(); const u = data && data.session && data.session.user; return u ? { id: u.id, email: u.email } : null; }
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
        const { error: e1 } = await sb.auth.updateUser({ password: pass }); if (e1) throw e1;
        const { error: e2 } = await sb.from('profiles').insert({ id: user.id, username: name });
        if (e2) { if (/duplicate|unique/i.test(e2.message)) throw new Error('That username was just taken. Pick another.'); throw e2; }
        return;
      }
      const a = PV.acc(); const u = a.find(x => x.id === user.id); u.username = name; u.pw = await sha(pass); PV.save(a);
    },
    async setPassword(pass) {
      if (LIVE) { const { error } = await sb.auth.updateUser({ password: pass }); if (error) throw error; return; }
      const s = await API.session(); const a = PV.acc(); const u = a.find(x => x.id === s.id); u.pw = await sha(pass); PV.save(a);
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
    async push(uid, state, ts) {
      if (!LIVE) { ls.set('pl:pv:data:' + uid, JSON.stringify({ data: state, ts })); return; }
      const { error } = await sb.from('app_state').upsert({ user_id: uid, data: state, updated_at: new Date(ts).toISOString() });
      if (error) throw error;
    }
  };

  /* ---------- styles ---------- */
  const css = `
  #plg{position:fixed;inset:0;z-index:400;background:radial-gradient(120% 70% at 50% 0%,#1a0b0d 0%,#050506 60%);color:#f4f4f5;
    font:16px/1.45 Barlow,-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;
    padding:max(24px,env(safe-area-inset-top)) 22px max(24px,env(safe-area-inset-bottom));overflow:auto;opacity:1;transition:opacity .35s}
  #plg.pl-hide{opacity:0;pointer-events:none}
  #plg .pl-pw{width:100%;max-width:380px;animation:plUp .45s cubic-bezier(.2,.9,.25,1)}
  @keyframes plUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  #plg .pl-lg{font-family:"Barlow Condensed","Arial Narrow",Impact,sans-serif;font-weight:800;font-size:56px;letter-spacing:.08em;line-height:1;text-align:center}
  #plg .pl-lg i{font-style:normal;color:#ff2d3d}
  #plg .pl-tg{text-align:center;color:#9b9ba3;margin:6px 0 26px;font-size:15px}
  #plg .pl-cd{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);border-radius:22px;padding:20px 18px;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
  #plg h2{margin:0 0 4px;font-size:22px;font-weight:600}
  #plg p.pl-s{margin:0 0 16px;color:#9b9ba3;font-size:14.5px}
  #plg label{display:block;margin:0 0 12px}
  #plg label span{display:block;font-size:12.5px;letter-spacing:.06em;text-transform:uppercase;color:#9b9ba3;margin:0 0 6px}
  #plg input{width:100%;box-sizing:border-box;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:14px;
    padding:13px 14px;font:inherit;font-size:17px;outline:none;transition:border-color .2s}
  #plg input:focus{border-color:#ff2d3d}
  #plg input.pl-code{letter-spacing:.5em;text-align:center;font-size:26px;font-weight:600;padding:12px 8px}
  #plg .pl-b{display:block;width:100%;border:0;border-radius:14px;padding:14px;font:inherit;font-weight:600;font-size:17px;cursor:pointer;
    background:#ff2d3d;color:#fff;margin-top:6px;transition:opacity .2s,transform .1s}
  #plg .pl-b:active{transform:scale(.98)}
  #plg .pl-b[disabled]{opacity:.5;pointer-events:none}
  #plg .pl-b.pl-g{background:rgba(255,255,255,.07);color:#f4f4f5}
  #plg .pl-ln{background:none;border:0;color:#9b9ba3;font:inherit;font-size:14.5px;cursor:pointer;padding:10px 0 0;display:block;margin:0 auto}
  #plg .pl-ln b{color:#f4f4f5;font-weight:600}
  #plg .pl-er{color:#ff6b6b;font-size:14px;min-height:20px;margin:2px 0 4px}
  #plg .pl-hint{font-size:13px;color:#6f6f78;margin:-6px 0 12px}
  #plg .pl-ok{color:#5bd46f}
  #plg .pl-pv{margin-top:14px;text-align:center;font-size:12.5px;color:#6f6f78}
  #plg .pl-pv b{color:#f2b705}
  #plg .pl-ft{text-align:center;color:#5d5d66;font-size:12.5px;margin-top:18px}
  #plm{position:fixed;inset:0;z-index:420;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px;
    font:16px/1.45 Barlow,-apple-system,system-ui,sans-serif;color:#f4f4f5;animation:plFade .2s}
  @keyframes plFade{from{opacity:0}}
  #plm .pl-cd{max-width:360px;width:100%;background:#111114;border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:22px 20px;text-align:center;animation:plUp .3s cubic-bezier(.2,.9,.25,1)}
  #plm h3{margin:8px 0 6px;font-size:21px}
  #plm p{margin:0 0 16px;color:#a3a3ab;font-size:15px}
  #plm button{width:100%;border:0;border-radius:14px;padding:13px;font:inherit;font-weight:600;font-size:16px;background:#ff2d3d;color:#fff;cursor:pointer}
  #plm .pl-ic{font-size:40px;line-height:1}
  #plm input{width:100%;box-sizing:border-box;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:14px;padding:12px 8px;font:inherit;font-size:26px;font-weight:600;letter-spacing:.5em;text-align:center;outline:none;margin:0 0 6px}
  #plm input:focus{border-color:#ff2d3d}
  #plm .pl-er{color:#ff6b6b;font-size:14px;min-height:20px;margin:0 0 8px}
  #plm button.pl-g{background:rgba(255,255,255,.07);color:#f4f4f5;margin-top:8px}
  #plm button[disabled]{opacity:.5;pointer-events:none}
  .placct .pl-del{display:block;margin:12px auto 0;background:none;border:0;color:#8a8a93;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer}
  .placct{margin-top:22px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)}
  .placct .pl-who{color:#9b9ba3;font-size:14px;margin:0 0 10px}
  .placct .pl-who b{color:#f4f4f5}
  .placct .pl-out{display:block;width:100%;border:1px solid rgba(255,90,79,.35);background:rgba(255,90,79,.08);color:#ff6b6b;border-radius:14px;padding:13px;font:inherit;font-weight:600;cursor:pointer}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- gate UI ---------- */
  let gate = null, resolveReady = null, me = null;
  const ready = new Promise(r => { resolveReady = r; });

  function shell(inner) {
    if (!gate) { gate = document.createElement('div'); gate.id = 'plg'; document.body.appendChild(gate); }
    gate.innerHTML = `<div class="pl-pw"><div class="pl-lg">PIT<i>LEAN</i></div><div class="pl-tg">Your garage, your rides, your crew.</div>
      <div class="pl-cd">${inner}</div>
      ${LIVE ? '' : '<div class="pl-pv"><b>Preview mode.</b> Accounts stay in this browser until the server is connected.</div>'}
      <div class="pl-ft">${canRide() ? '' : 'Riding and sensor tests work on your phone. Everything else works here.'}</div></div>`;
    const f = gate.querySelector('input'); if (f && !isPhone) setTimeout(() => f.focus(), 60);
    return gate;
  }
  const $ = s => gate.querySelector(s);
  const err = t => { const e = $('.pl-er'); if (e) e.textContent = t || ''; };
  async function busy(btn, fn) {
    const t = btn.textContent; btn.disabled = true; btn.textContent = 'Please wait…'; err('');
    try { await fn(); } catch (e) { err(niceErr(e)); } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = t; } }
  }
  const onEnter = (sel, btnSel) => gate.querySelectorAll(sel).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $(btnSel).click(); } }));

  function vStart() {
    shell(`<h2>Welcome</h2><p class="pl-s">Create an account with your email, or sign in.</p>
      <button class="pl-b" id="pA" type="button">Create account</button>
      <button class="pl-b pl-g" id="pB" type="button">Sign in</button>`);
    $('#pA').onclick = () => vEmail('signup');
    $('#pB').onclick = vSignIn;
  }

  function vEmail(mode, pre) {
    const reset = mode === 'reset';
    shell(`<h2>${reset ? 'Reset password' : 'Create account'}</h2>
      <p class="pl-s">${reset ? 'We will email you a code to set a new password.' : 'Enter your email. We will send you a sign-up code.'}</p>
      <label><span>Email</span><input id="pE" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${esc(pre || '')}"></label>
      <div class="pl-er"></div>
      <button class="pl-b" id="pS" type="button">Send code</button>
      <button class="pl-ln" id="pBk" type="button">${reset ? 'Back to <b>sign in</b>' : 'Have an account? <b>Sign in</b>'}</button>`);
    $('#pBk').onclick = vSignIn;
    onEnter('#pE', '#pS');
    $('#pS').onclick = e => busy(e.target, async () => {
      const email = $('#pE').value.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address.');
      const shown = await API.sendCode(email, !reset);
      vCode(mode, email, shown);
    });
  }

  function vCode(mode, email, shown) {
    shell(`<h2>Check your email</h2><p class="pl-s">We sent a 6-digit code to <b>${esc(email)}</b>. If the email has a link instead, tap it on this device.</p>
      ${shown ? `<p class="pl-hint">Preview mode: your code is <b class="pl-ok">${shown}</b></p>` : ''}
      <label><span>Code</span><input id="pC" class="pl-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*"></label>
      <div class="pl-er"></div>
      <button class="pl-b" id="pV" type="button">Verify</button>
      <button class="pl-ln" id="pR" type="button">Didn't get it? <b>Send again</b></button>
      <button class="pl-ln" id="pBk" type="button">Use a different email</button>`);
    const c = $('#pC');
    c.addEventListener('input', () => { c.value = c.value.replace(/\D/g, '').slice(0, 6); if (c.value.length === 6) $('#pV').click(); });
    $('#pBk').onclick = () => vEmail(mode, email);
    $('#pR').onclick = e => busy(e.target, async () => { const s = await API.sendCode(email, mode !== 'reset'); err(''); if (s) vCode(mode, email, s); else { const h = $('.pl-er'); h.innerHTML = '<span class="pl-ok">New code sent.</span>'; } });
    $('#pV').onclick = e => busy(e.target, async () => {
      if (c.value.length !== 6) throw new Error('Enter the 6 digits from the email.');
      if (vCode.busy) return; vCode.busy = true;
      let user;
      try { user = await API.verifyCode(email, c.value); }
      catch (x) { const s = await API.session().catch(() => null); if (s && s.email === email) user = s; else throw x; }
      finally { vCode.busy = false; }
      if (mode === 'reset') return vNewPass(user);
      const prof = await API.profile(user.id);
      if (prof && prof.username) return enter(user, prof.username);
      vUser(user);
    });
  }

  function vUser(user) {
    shell(`<h2>Pick a username</h2><p class="pl-s">This is how other riders see you. You sign in with it too.</p>
      <label><span>Username</span><input id="pU" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="e.g. desert.rider"></label>
      <p class="pl-hint" id="pUh">3 to 20 characters: letters, numbers, dot or underscore.</p>
      <label><span>Password</span><input id="pP" type="password" autocomplete="new-password" minlength="8"></label>
      <label><span>Confirm password</span><input id="pP2" type="password" autocomplete="new-password"></label>
      <div class="pl-er"></div>
      <button class="pl-b" id="pF" type="button">Finish</button>
      <button class="pl-ln" id="pO" type="button">Sign out</button>`);
    const u = $('#pU'), h = $('#pUh'); let t = 0;
    u.addEventListener('input', () => {
      u.value = u.value.toLowerCase().replace(/[^a-z0-9_.]/g, '');
      clearTimeout(t); const v = u.value;
      if (!USER_RE.test(v)) { h.className = 'pl-hint'; h.textContent = '3 to 20 characters: letters, numbers, dot or underscore.'; return; }
      t = setTimeout(async () => { try { const ok = await API.usernameFree(v); if (u.value !== v) return; h.className = 'pl-hint ' + (ok ? 'pl-ok' : ''); h.style.color = ok ? '' : '#ff6b6b'; h.textContent = ok ? '@' + v + ' is free' : '@' + v + ' is taken'; } catch (_) {} }, 350);
    });
    $('#pO').onclick = async () => { await API.signOut(); vStart(); };
    onEnter('#pP2', '#pF');
    $('#pF').onclick = e => busy(e.target, async () => {
      const name = normUser(u.value), p = $('#pP').value, p2 = $('#pP2').value;
      if (!USER_RE.test(name)) throw new Error('Usernames are 3 to 20 characters: letters, numbers, dot or underscore.');
      if (p.length < 8) throw new Error('Use at least 8 characters for the password.');
      if (p !== p2) throw new Error('The passwords do not match.');
      if (!(await API.usernameFree(name))) throw new Error('@' + name + ' is taken. Pick another.');
      await API.finish(user, name, p);
      enter(user, name, true);
    });
  }

  function vNewPass(user) {
    shell(`<h2>New password</h2><p class="pl-s">Choose a new password for <b>${esc(user.email)}</b>.</p>
      <label><span>New password</span><input id="pP" type="password" autocomplete="new-password"></label>
      <label><span>Confirm password</span><input id="pP2" type="password" autocomplete="new-password"></label>
      <div class="pl-er"></div><button class="pl-b" id="pF" type="button">Save and sign in</button>`);
    onEnter('#pP2', '#pF');
    $('#pF').onclick = e => busy(e.target, async () => {
      const p = $('#pP').value; if (p.length < 8) throw new Error('Use at least 8 characters for the password.');
      if (p !== $('#pP2').value) throw new Error('The passwords do not match.');
      await API.setPassword(p);
      const prof = await API.profile(user.id);
      if (prof && prof.username) return enter(user, prof.username);
      vUser(user);
    });
  }

  function vSignIn() {
    shell(`<h2>Sign in</h2><p class="pl-s">Use your email or username and your password.</p>
      <label><span>Email or username</span><input id="pW" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <label><span>Password</span><input id="pP" type="password" autocomplete="current-password"></label>
      <div class="pl-er"></div>
      <button class="pl-b" id="pI" type="button">Sign in</button>
      <button class="pl-ln" id="pFg" type="button">Forgot password?</button>
      <button class="pl-ln" id="pNw" type="button">New here? <b>Create account</b></button>`);
    $('#pFg').onclick = () => { const w = $('#pW').value.trim(); vEmail('reset', w.includes('@') ? w : ''); };
    $('#pNw').onclick = () => vEmail('signup');
    onEnter('#pW,#pP', '#pI');
    $('#pI').onclick = e => busy(e.target, async () => {
      const w = $('#pW').value.trim(), p = $('#pP').value;
      if (!w || !p) throw new Error('Enter your email or username and your password.');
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
    let cloud = null; try { cloud = await API.pull(user.id); } catch (_) {}
    if (cloud && cloud.data && (localOwner !== user.id || !hasLocal || cloud.ts > localTs)) {
      ls.set(KEY, JSON.stringify(cloud.data)); ls.set(K_TS, String(cloud.ts));
    } else if (!cloud && (localOwner !== user.id || !hasLocal)) {
      ls.del(KEY); ls.set(K_FRESH, username);
    }
    ls.set(K_UID, user.id);
    if (gate) { gate.classList.add('pl-hide'); setTimeout(() => { gate && gate.remove(); gate = null; }, 380); }
    resolveReady(me);
  }

  /* ---------- sync: the app calls PL.sync(S) after every save ---------- */
  let syncT = 0, pending = null;
  function sync(S) {
    if (!me) return;
    const ts = Date.now(); ls.set(K_TS, String(ts));
    pending = { S, ts }; clearTimeout(syncT);
    syncT = setTimeout(flush, 2500);
  }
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
    clearTimeout(syncT); if (!pending || !me) return; const p = pending; pending = null;
    try { await API.push(me.id, p.S, p.ts); } catch (_) { pending = pending || p; syncT = setTimeout(flush, 15000); }
    try { const pub = pubOf(p.S), k = JSON.stringify(pub); if (k !== lastPub) { await API.pushPub(me.id, pub); lastPub = k; } } catch (_) {}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  async function signOut() {
    await flush();
    await API.signOut();
    [KEY, K_UID, K_TS, K_FRESH, K_USER].forEach(ls.del);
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
  function acctHTML() {
    if (!me) return '';
    return `<div class="placct"><p class="pl-who">Signed in as <b>@${esc(me.username)}</b>${me.email ? ' · ' + esc(me.email) : ''}</p>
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
        [KEY, K_UID, K_TS, K_FRESH, K_USER].forEach(ls.del);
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

  window.PL = { client: LIVE ? sb : null, ready, riders, canRide, noRide, sync, flush, signOut, acctHTML, takeFresh, live: LIVE, get user() { return me; } };

  /* ---------- start ---------- */
  async function start() {
    try {
      const s = await API.session();
      if (s) {
        let prof = null; try { prof = await API.profile(s.id); } catch (_) {
          /* offline: trust the last signed-in user on this device */
          try { const u = JSON.parse(ls.get(K_USER) || 'null'); if (u && u.id === s.id) prof = { username: u.username }; } catch (_) {}
        }
        if (prof && prof.username) return enter(s, prof.username);
        return vUser(s);
      }
    } catch (_) {}
    vStart();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

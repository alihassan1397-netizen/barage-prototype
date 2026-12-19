/* Pitlean chats: photos and videos (Ali 13:48Z Dec 17 "attach photos and videos through chat").
   The picture button left of the message box opens the phone's photo picker (several at once).
   Photos are shrunk on the phone (longest side 1600 px, JPEG) before upload; videos go up as they are (50 MB max)
   with a small cover picture made on the phone so the bubble shows straight away.
   Files live in the PRIVATE storage bucket "dm" at <sender>/<recipient>/<id>.<ext>: only those two riders can open them
   (short-lived signed links). The message row keeps body = caption (or "📷 Photo" / "🎥 Video", which is also what
   push notifications and the chat list show) and att = { k: 'img'|'vid', p, t?, w, h, d?, nc? }. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const sb = () => window.PL && PL.client;
  const uid = () => window.PL && PL.user && PL.user.id;
  const MAX_VID = 50 * 1024 * 1024, MAX_FILES = 10, LONG = 1280, MAX_SEC = 60; /* Ali 07:03Z Dec 19: photos compressed harder (1280 px, q .72); videos over 1 min must be trimmed to a 1 min part */
  const LABEL = { img: '📷 Photo', vid: '🎥 Video', aud: '🎤 Voice message' };
  const LOCAL = {};   /* client id -> { u: preview url, t: cover url, f: file/blob to upload, tb: cover blob, ext, type } (this session only) */
  const URLS = {};    /* storage path -> { u, exp } */

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="M4.5 17.5l5-5 3.5 3.5 2.5-2.5 4 4"/></svg>';
  const CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.4" r="3.6"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
  const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M10 4h4M6.5 7l.9 12a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l.9-12M10 11v6M14 11v6"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="#fff"/></svg>';
  /* Ali 07:30Z Dec 19 picked "Sport bike dash": voice messages show a rising LED rev bar (yellow -> orange -> red zone) that lights up through the seconds */
  const LEDN = 24, LEDS = Array.from({ length: LEDN }, (_, i) => { const x = i / LEDN; return `<i class="${x >= .8 ? 'r' : x >= .6 ? 'o' : ''}" style="height:${Math.round(22 + Math.pow(x, 1.5) * 78)}%"></i>`; }).join('');
  const PAUSE = '<svg viewBox="0 0 24 24"><path d="M7.5 5h3v14h-3zM13.5 5h3v14h-3z" fill="#fff"/></svg>';

  const css = `
  .cinp.hasatt{padding-left:4px}
  .dmatt{width:44px;height:44px;flex:none;border-radius:50%;display:grid;place-items:center;background:none;border:0;color:#d8d8dc;margin-right:4px;transition:transform .2s}
  .dmatt svg{width:24px;height:24px}
  .dmatt:active{transform:scale(.88)}
  #dmC .cbub.hasm{padding:4px!important;width:min(72vw,270px);position:relative;overflow:hidden}
  #dmC .cbub.hasm>span{display:block;padding:7px 10px 0}
  #dmC .cbub.hasm>em{margin:4px 10px 5px!important}
  #dmC .cbub.hasm.nocap>em{position:absolute;right:10px;bottom:10px;margin:0!important;padding:3px 7px;border-radius:10px;background:rgba(0,0,0,.5);color:#fff!important}
  #dmC .cmsg.gn .cbub.hasm.nocap>em{display:none!important}
  .cmed{position:relative;display:block;width:100%;max-height:360px;border-radius:20px;font-style:normal;overflow:hidden;background:#1b1b1f;border:0;padding:0;cursor:pointer}
  .cmed img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .25s}
  .cmed img.in{opacity:1}
  .cmed:not(.ok)::before{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.07) 50%,transparent 70%);background-size:200% 100%;animation:cmShim 1.2s linear infinite}
  @keyframes cmShim{from{background-position:150% 0}to{background-position:-50% 0}}
  .cmed .cmpl{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(0,0,0,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:grid;place-items:center}
  .cmed .cmpl svg{width:24px;height:24px;margin-left:3px}
  .cmed .cmdu{position:absolute;left:8px;bottom:8px;font:600 12px/1 var(--sans,system-ui);color:#fff;background:rgba(0,0,0,.5);padding:4px 7px;border-radius:9px}
  .cmed .cmno{position:absolute;inset:0;display:grid;place-items:center;font-size:13px;color:#9a9aa2}
  #dmC .cmsg.pend .cmed::after{content:'';position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid rgba(255,255,255,.25);border-top-color:#fff;animation:cmSpin .8s linear infinite}
  #dmC .cmsg.pend .cbub.hasm{opacity:1}
  #dmC .cmsg.pend .cmed img{filter:brightness(.7)}
  @keyframes cmSpin{to{transform:rotate(360deg)}}
  .cmv{position:fixed;inset:0;z-index:400;background:#000;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .22s;touch-action:none}
  .cmv.on{opacity:1}
  .cmv img,.cmv video{max-width:100%;max-height:100%;object-fit:contain;transition:transform .22s}
  .cmv video{width:100%;touch-action:auto}
  .cmv .cmx{position:absolute;top:calc(env(safe-area-inset-top) + 12px);right:14px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;display:grid;place-items:center;z-index:2}
  .cmv .cmx svg{width:22px;height:22px}
  .cinp #dmT{height:44px!important;min-height:44px;align-self:center;line-height:normal!important;-webkit-text-fill-color:#fff}
  .cinp #dmT::placeholder{-webkit-text-fill-color:#9a9aa2;color:#9a9aa2}
  .cmtr{flex:none;padding:10px 16px 0}
  .cmtrh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px}
  .cmtrh b{font:600 13px/1.2 var(--sans,system-ui);color:#fff}
  .cmtrt{font:600 13px/1 var(--sans,system-ui);color:#ffd34d;font-variant-numeric:tabular-nums;flex:none}
  .cmtrs{position:relative;height:52px;border-radius:12px;overflow:hidden;background:#1b1b1f;touch-action:none;cursor:grab}
  .cmtrf{position:absolute;inset:0;display:flex}
  .cmtrf img{flex:1;min-width:0;height:100%;object-fit:cover;opacity:.45}
  .cmtrw{position:absolute;top:0;bottom:0;border:3px solid #ffd34d;border-radius:12px;box-shadow:0 0 0 999px rgba(0,0,0,.45);background:rgba(255,211,77,.08)}
  .cmtrw i{position:absolute;top:50%;width:4px;height:20px;margin-top:-10px;border-radius:2px;background:#ffd34d}
  .cmtrw i:first-child{left:4px}.cmtrw i:last-child{right:4px}
  .cmtrw.drag{background:rgba(255,211,77,.18)}
  .cmrt u{position:absolute;left:4px;bottom:4px;font:700 10px/1 var(--sans,system-ui);text-decoration:none;color:#111;background:#ffd34d;padding:2px 4px;border-radius:5px}
  .dmptr{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 84px);width:38px;height:38px;margin-left:-19px;border-radius:50%;background:#202024;color:#fff;display:grid;place-items:center;z-index:5;opacity:0;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.4)}
  .dmptr svg{width:20px;height:20px}
  .dmptr.spin svg{animation:cmSpin .8s linear infinite}
  .cinp.has2 .dmatt{width:40px;margin-right:0}
  .cinp.has2 #dmA{margin-right:4px}
  .dmmic{display:none}
  .cinp.empty .dmmic{display:grid}
  .cinp.empty #dmS{display:none}
  .cinp.vrec>*:not(.dmrec){display:none!important}
  .cinp.vrec{padding:0 5px!important}
  .dmrec{flex:1;display:flex;align-items:center;gap:8px;height:100%;min-width:0;animation:dmrIn .2s ease-out}
  @keyframes dmrIn{from{opacity:0;transform:translateY(6px)}}
  .dmrec button{width:44px;height:44px;flex:none;border-radius:50%;border:0;display:grid;place-items:center}
  .dmrec button svg{width:22px;height:22px}
  .dmrdel{background:none;color:#ff5a6a}
  .dmrgo{background:var(--acc,#e0284a);color:var(--on-acc,#fff)}
  .dmrec button:active{transform:scale(.9)}
  .dmrt{display:flex;align-items:center;gap:7px;font:600 15px/1 var(--sans,system-ui);color:#fff;font-variant-numeric:tabular-nums;flex:none}
  .dmrt i{width:9px;height:9px;border-radius:50%;background:#ff3b4e;animation:dmrB 1s ease-in-out infinite}
  @keyframes dmrB{50%{opacity:.25}}
  .dmrw{flex:1;min-width:0;height:30px!important}
  #dmC .cbub.hasa{width:min(64vw,236px)}
  .cmau{display:flex;align-items:center;gap:10px;font-style:normal;min-height:40px}
  .cmap{width:38px;height:38px;flex:none;border-radius:50%;border:0;padding:0;background:rgba(255,255,255,.18);display:grid;place-items:center}
  .cmap b{display:grid;place-items:center}
  .cmap svg{width:18px;height:18px}
  .cmap .i1 svg{margin-left:2px}
  .cmap .i2,.cmau.play .cmap .i1{display:none}
  .cmau.play .cmap .i2{display:grid}
  .cmau.load .cmap{animation:cmSpinO .9s linear infinite}
  @keyframes cmSpinO{50%{opacity:.45}}
  .cmal{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;font-style:normal}
  .cmaw{height:26px;display:flex;align-items:flex-end;gap:2px;font-style:normal}
  .cmaw i{flex:1;min-width:0;border-radius:1.5px;background:rgba(255,255,255,.16);transition:background .12s,box-shadow .12s}
  .cmaw i.on{background:#ffd34d;box-shadow:0 0 4px rgba(255,190,50,.8)}
  .cmaw i.o.on{background:#ff8a2b;box-shadow:0 0 4px rgba(255,138,43,.85)}
  .cmaw i.r.on{background:#ff2d46;box-shadow:0 0 5px rgba(255,45,70,.9)}
  .cmsg.me .cmaw i:not(.on){background:rgba(0,0,0,.22)}
  .cmad{font:800 italic 17px/1 var(--sans,system-ui);color:#fff;letter-spacing:-.3px;font-variant-numeric:tabular-nums}
  .cmr{position:fixed;inset:0;z-index:420;background:#000;display:flex;flex-direction:column;opacity:0;transform:translateY(24px);transition:opacity .22s,transform .24s cubic-bezier(.2,.8,.2,1);padding:calc(env(safe-area-inset-top) + 8px) 0 calc(env(safe-area-inset-bottom) + 12px)}
  .cmr.on{opacity:1;transform:none}
  .cmrh{display:flex;align-items:center;justify-content:space-between;padding:0 14px;height:52px;flex:none}
  .cmrh b{font:600 16px/1 var(--sans,system-ui);color:#fff}
  .cmrh i{width:44px}
  .cmrx{width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;display:grid;place-items:center}
  .cmrx svg{width:22px;height:22px}
  .cmrbig{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px 0}
  .cmrbig img,.cmrbig video{max-width:100%;max-height:100%;object-fit:contain;display:block}
  .cmrbig video{width:100%}
  .cmrs{flex:none;display:flex;gap:10px;overflow-x:auto;padding:12px 16px 6px;scrollbar-width:none}
  .cmrs::-webkit-scrollbar{display:none}
  .cmrt{position:relative;width:64px;height:64px;flex:none;border-radius:14px;border:2px solid transparent;padding:0;background:#1b1b1f;overflow:visible}
  .cmrt img,.cmrt video{width:100%;height:100%;object-fit:cover;border-radius:12px;display:block;pointer-events:none}
  .cmrt.sel{border-color:#fff}
  .cmrt b{position:absolute;left:50%;top:50%;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:rgba(0,0,0,.55);display:grid;place-items:center}
  .cmrt b svg{width:13px;height:13px;margin-left:2px}
  .cmrt i{position:absolute;top:-7px;right:-7px;width:24px;height:24px;border-radius:50%;background:#ff3b4e;color:#fff;display:grid;place-items:center;box-shadow:0 0 0 2px #000}
  .cmrt i svg{width:13px;height:13px}
  .cmradd{border:2px dashed rgba(255,255,255,.35);color:#fff;font:300 30px/1 var(--sans,system-ui);background:none}
  .cmrs{padding-top:14px}
  .cmrcap{flex:none;padding:8px 16px}
  .cmrcap input{width:100%;height:50px;border-radius:25px;border:0!important;outline:0;background:#202024!important;color:#fff;padding:0 20px!important;font:400 17px/1 var(--sans,system-ui)!important;box-sizing:border-box}
  .cmrcap input::placeholder{color:#9a9aa2}
  .cmrb{flex:none;display:flex;gap:12px;padding:6px 16px 0}
  .cmrb button{flex:1;height:54px;border-radius:27px;border:0;display:flex;align-items:center;justify-content:center;gap:8px;font:600 17px/1 var(--sans,system-ui)}
  .cmrb svg{width:21px;height:21px}
  .cmrdel{background:#202024;color:#ff5a6a}
  .cmrgo{background:var(--acc,#e0284a);color:var(--on-acc,#fff)}
  .cmrb button:active{transform:scale(.97)}
  .cmr.busy .cmrgo{opacity:.6;pointer-events:none}`;

  /* ---------- bubble HTML (called from dmHTML in index.html) ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dur = d => { d = Math.round(d || 0); return Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0'); };
  function html(m) {
    const a = m.a; if (!a) return '';
    if (a.k === 'aud') {
      const v = String(a.v || '').replace(/[^1-9]/g, '').padEnd(28, '3').slice(0, 28), key = a.p || m.c || '';
      const on = key && key === auKey;
      return `<span class="cmau${on ? ' play' : ''}" data-key="${esc(key)}" data-p="${esc(a.p || '')}" data-c="${esc(m.c || '')}" data-d="${Math.round(a.d || 0)}">`
        + `<button class="cmap" type="button" aria-label="Play voice message"><b class="i1">${PLAY}</b><b class="i2">${PAUSE}</b></button>`
        + `<i class="cmal"><i class="cmad">${dur(a.d)}</i><i class="cmaw">${LEDS}</i></i></span>`;
    }
    const L = m.c && LOCAL[m.c];
    const w = a.w || 4, h = a.h || 3, ratio = Math.max(.56, Math.min(1.8, w / h));
    const cover = a.k === 'vid' ? a.t : a.p;
    const src = L ? (a.k === 'vid' ? L.t : L.u) : (cover && URLS[cover] && URLS[cover].u);
    const ok = !!src || (a.k === 'vid' && !cover && !!a.p);
    return `<button class="cmed${ok ? ' ok' : ''}" type="button" data-k="${a.k}" data-p="${esc(a.p || '')}" data-cv="${esc(cover || '')}" data-c="${esc(m.c || '')}"${a.e ? ` data-s="${+a.s || 0}" data-e="${+a.e}"` : ''} style="aspect-ratio:${ratio.toFixed(3)}" aria-label="${a.k === 'vid' ? 'Play video' : 'Open photo'}">`
      + (src ? `<img src="${esc(src)}" alt="" class="in">` : cover ? '<img alt="">' : '')
      + (a.k === 'vid' ? `<i class="cmpl">${PLAY}</i>${a.d ? `<i class="cmdu">${dur(a.d)}</i>` : ''}` : '')
      + '</button>';
  }
  const bubClass = m => !m.a ? '' : m.a.k === 'aud' ? ' hasa' : ' hasm' + (m.a.nc ? ' nocap' : '');
  const showText = m => !(m.a && m.a.nc);

  /* ---------- signed links for the covers on screen ---------- */
  function fresh(p) { const x = URLS[p]; return x && x.exp > Date.now() + 60000 ? x.u : null; }
  async function links(paths) {
    const c = sb(); paths = [...new Set(paths.filter(p => p && !fresh(p)))]; if (!c || !paths.length) return;
    try {
      const { data, error } = await c.storage.from('dm').createSignedUrls(paths, 3600);
      if (error) throw error;
      (data || []).forEach(x => { if (x.signedUrl) URLS[x.path] = { u: x.signedUrl, exp: Date.now() + 3500e3 }; else URLS[x.path] = { u: '', exp: Date.now() + 30e3, bad: 1 }; });
    } catch (_) { paths.forEach(p => URLS[p] = { u: '', exp: Date.now() + 15e3, bad: 1 }); }
  }
  async function hydrate() {
    const els = [...document.querySelectorAll('.cmed:not(.ok)')]; if (!els.length) return;
    const need = els.map(e => e.dataset.cv).filter(Boolean); await links(need);
    els.forEach(e => {
      const p = e.dataset.cv, x = URLS[p];
      if (x && x.u) { let im = e.querySelector('img'); if (!im) { im = document.createElement('img'); im.alt = ''; e.prepend(im); }
        im.onload = () => im.classList.add('in'); im.src = x.u; e.classList.add('ok'); }
      else if (x && x.bad && !e.querySelector('.cmno')) { e.classList.add('ok'); e.insertAdjacentHTML('beforeend', '<i class="cmno">Not available</i>'); }
    });
  }
  let hT = 0; const kick = () => { if (hT || !document.getElementById('dmC')) return; hT = requestAnimationFrame(() => { hT = 0; hydrate(); }); };

  /* ---------- picking + preparing files ---------- */
  function loadImg(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
  function toBlob(cv, q) { return new Promise(ok => cv.toBlob(b => ok(b), 'image/jpeg', q)); }
  async function prepImage(f) {
    const url = URL.createObjectURL(f);
    let im; try { im = await loadImg(url); } catch (_) { URL.revokeObjectURL(url); throw new Error("This photo type can't be opened here"); }
    const w0 = im.naturalWidth, h0 = im.naturalHeight;
    if (f.type === 'image/gif' && f.size < 8e6) return { u: url, f, ext: 'gif', type: 'image/gif', w: w0, h: h0 }; /* keep animation */
    const s = Math.min(1, LONG / Math.max(w0, h0)), w = Math.round(w0 * s), h = Math.round(h0 * s);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
    const b = await toBlob(cv, .72); URL.revokeObjectURL(url);
    if (!b) throw new Error("This photo couldn't be prepared");
    return { u: URL.createObjectURL(b), f: b, ext: 'jpg', type: 'image/jpeg', w, h };
  }
  function prepVideo(f) {
    if (f.size > MAX_VID) return Promise.reject(new Error('Video too big (50 MB max). Try a shorter clip'));
    const url = URL.createObjectURL(f), ext = /quicktime/.test(f.type) ? 'mov' : /webm/.test(f.type) ? 'webm' : 'mp4';
    const type = f.type && /^video\/(mp4|quicktime|webm)$/.test(f.type) ? f.type : 'video/mp4';
    return new Promise(done => {
      const v = document.createElement('video'); let fin = false;
      const out = (tb, t) => { if (fin) return; fin = true;
        const r = { u: url, f, ext, type, w: v.videoWidth || 9, h: v.videoHeight || 16, d: isFinite(v.duration) ? v.duration : 0, tb, t };
        v.removeAttribute('src'); try { v.load(); } catch (_) {} done(r); };
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', '');
      v.onloadedmetadata = () => { try { v.currentTime = Math.min(.3, (v.duration || 1) / 2); } catch (_) { out(); } };
      v.onseeked = async () => {
        try {
          const s = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas');
          cv.width = Math.round(v.videoWidth * s); cv.height = Math.round(v.videoHeight * s); cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
          const tb = await toBlob(cv, .75); out(tb, tb ? URL.createObjectURL(tb) : null);
        } catch (_) { out(); }
      };
      v.onerror = () => out();
      setTimeout(() => out(), 6000);
      v.src = url;
    });
  }

  /* ---------- picking -> review screen (Ali 06:48Z Dec 19: "if I send photo it asks send or delete, because I accidentally selected more") ----------
     Picked (or camera) photos/videos open a full screen review first: big preview, thumbnail strip (× on each), caption,
     Delete (drops the one shown) and Send N. Nothing is uploaded until Send. */
  let picker = null;
  function filePicker(cam, onFiles) {
    if (!picker) { picker = document.createElement('input'); picker.type = 'file'; picker.style.display = 'none'; document.body.append(picker); }
    picker.accept = 'image/*,video/*'; picker.multiple = !cam;
    if (cam) picker.setAttribute('capture', 'environment'); else picker.removeAttribute('capture');
    picker.value = '';
    picker.onchange = () => { const f = [...(picker.files || [])]; if (f.length) onFiles(f); };
    picker.click();
  }
  function pick(id, input, cam) {
    if (!uid()) { toast('Sign in to send photos and videos'); return; }
    filePicker(cam, files => review(id, files, input));
  }

  let rv = null;
  const newId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  function review(id, files, input) {
    if (!rv) {
      const el = document.createElement('div'); el.className = 'cmr';
      el.innerHTML = `<div class="cmrh"><button class="cmrx" type="button" aria-label="Discard all">${(window.UI && UI.I && UI.I.x) || '×'}</button><b class="cmrn"></b><i></i></div>
        <div class="cmrbig"></div>
        <div class="cmrs"></div>
        <div class="cmrcap"><input maxlength="1000" placeholder="Add a caption" enterkeyhint="done" autocomplete="off"></div>
        <div class="cmrb"><button class="cmrdel" type="button">${TRASH}<span>Delete</span></button><button class="cmrgo" type="button"><span>Send</span>${(window.UI && UI.I && UI.I.send) || ''}</button></div>`;
      document.body.append(el); requestAnimationFrame(() => el.classList.add('on'));
      rv = { id, el, items: [], cur: 0, input };
      const cap = el.querySelector('.cmrcap input');
      if (input && input.value.trim()) cap.value = input.value.trim().slice(0, 1000);
      cap.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); cap.blur(); } };
      el.querySelector('.cmrx').onclick = () => closeReview();
      el.querySelector('.cmrdel').onclick = () => { const it = rv.items[rv.cur]; if (it) dropItem(it); };
      el.querySelector('.cmrgo').onclick = () => sendReview();
      el.querySelector('.cmrs').onclick = e => {
        const x = e.target.closest('.cmrt i'); const t = e.target.closest('.cmrt'); const add = e.target.closest('.cmradd');
        if (add) { filePicker(false, f => review(rv.id, f)); return; }
        if (!t) return; const it = rv.items.find(q => q.key === t.dataset.key); if (!it) return;
        if (x) dropItem(it); else { rv.cur = rv.items.indexOf(it); drawReview(); }
      };
    }
    let over = false;
    for (const f of files) {
      if (rv.items.length >= MAX_FILES) { over = true; break; }
      const k = /^video\//.test(f.type) ? 'vid' : /^image\//.test(f.type) ? 'img' : null;
      if (!k) { toast('Only photos and videos'); continue; }
      const it = { key: newId(), k, raw: URL.createObjectURL(f), P: null };
      it.pr = (k === 'img' ? prepImage(f) : prepVideo(f)).then(P => { it.P = P; if (k === 'vid' && P.d > MAX_SEC + .5) { it.s = 0; it.e = MAX_SEC; it.long = 1; if (rv && rv.items[rv.cur] === it) drawReview(true); else if (rv) drawReview(); } }, e => { toast(e.message || 'Could not add that file'); dropItem(it); });
      rv.items.push(it);
    }
    if (over) toast('Up to ' + MAX_FILES + ' at a time');
    if (!rv.items.length) { closeReview(); return; }
    rv.cur = Math.max(0, rv.items.length - 1 - (files.length > 1 ? files.length - 1 : 0));
    if (rv.cur >= rv.items.length) rv.cur = rv.items.length - 1;
    drawReview();
  }
  function drawReview(force) {
    if (!rv) return; const n = rv.items.length, el = rv.el;
    el.querySelector('.cmrn').textContent = n === 1 ? '1 selected' : n + ' selected';
    el.querySelector('.cmrgo span').textContent = n > 1 ? 'Send ' + n : 'Send';
    const it = rv.items[rv.cur], big = el.querySelector('.cmrbig');
    if (it && (big.dataset.key !== it.key || force)) {
      big.dataset.key = it.key;
      big.innerHTML = it.k === 'vid' ? `<video src="${esc(it.raw)}" controls playsinline muted></video>` : `<img src="${esc(it.raw)}" alt="">`;
      trimUI(it);
    }
    el.querySelector('.cmrs').innerHTML = rv.items.map((q, i) => `<button class="cmrt${i === rv.cur ? ' sel' : ''}" type="button" data-key="${q.key}" aria-label="Show ${q.k === 'vid' ? 'video' : 'photo'} ${i + 1}">`
      + (q.k === 'vid' ? `<video src="${esc(q.raw)}#t=0.3" muted playsinline preload="metadata"></video><b>${PLAY}</b>${q.long ? '<u>1:00</u>' : ''}` : `<img src="${esc(q.raw)}" alt="">`)
      + `<i role="button" aria-label="Remove">${(window.UI && UI.I && UI.I.x) || '×'}</i></button>`).join('')
      + (n < MAX_FILES ? `<button class="cmrt cmradd" type="button" aria-label="Add more">+</button>` : '');
    const s = el.querySelector('.cmrt.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  /* ---------- 1 minute video trim (Ali 07:03Z Dec 19: "if it's longer than 1 minute it asks to trim it", "select 1 minute out of that") ----------
     A strip of frames under the preview with a 1:00 window you drag. The preview loops only that minute.
     Sent as the same file plus s/e (start/end seconds): every player in the app plays only that minute. */
  function trimUI(it) {
    const old = rv.el.querySelector('.cmtr'); if (old) old.remove();
    if (!it.long || !it.P) return;
    const D = it.P.d, box = document.createElement('div'); box.className = 'cmtr';
    box.innerHTML = `<div class="cmtrh"><b>Video is ${dur(D)} long. Pick the 1 minute to send</b><span class="cmtrt"></span></div><div class="cmtrs"><div class="cmtrf"></div><div class="cmtrw"><i></i><i></i></div></div>`;
    rv.el.querySelector('.cmrbig').after(box);
    const strip = box.querySelector('.cmtrs'), win = box.querySelector('.cmtrw'), lab = box.querySelector('.cmtrt'), v = rv.el.querySelector('.cmrbig video');
    const draw = () => { const W = strip.clientWidth; win.style.width = (MAX_SEC / D * 100) + '%'; win.style.left = (it.s / D * 100) + '%'; lab.textContent = dur(it.s) + ' – ' + dur(it.e); };
    draw();
    if (v) {
      v.addEventListener('loadedmetadata', () => { try { v.currentTime = it.s; } catch (_) {} });
      v.addEventListener('timeupdate', () => { if (v.currentTime < it.s - .3 || v.currentTime > it.e) { try { v.currentTime = it.s; } catch (_) {} } });
    }
    let x0 = null, s0 = 0;
    const down = e => { const t = e.touches ? e.touches[0] : e; x0 = t.clientX; s0 = it.s; win.classList.add('drag'); e.preventDefault(); };
    const move = e => { if (x0 == null) return; const t = e.touches ? e.touches[0] : e, W = strip.clientWidth || 1;
      it.s = Math.max(0, Math.min(D - MAX_SEC, s0 + (t.clientX - x0) / W * D)); it.e = it.s + MAX_SEC; draw();
      if (v) { try { v.pause(); v.currentTime = it.s; } catch (_) {} } e.preventDefault(); };
    const up = () => { if (x0 == null) return; x0 = null; win.classList.remove('drag'); it.s = Math.round(it.s * 10) / 10; it.e = Math.round((it.s + MAX_SEC) * 10) / 10; draw(); };
    strip.addEventListener('touchstart', down, { passive: false }); strip.addEventListener('mousedown', down);
    window.addEventListener('touchmove', move, { passive: false }); window.addEventListener('mousemove', move);
    window.addEventListener('touchend', up); window.addEventListener('mouseup', up);
    /* frames along the strip */
    const fr = box.querySelector('.cmtrf'), N = 9;
    if (it.frames) { fr.innerHTML = it.frames.map(u => `<img src="${u}" alt="">`).join(''); return; }
    const vv = document.createElement('video'); vv.muted = true; vv.playsInline = true; vv.preload = 'auto'; vv.setAttribute('playsinline', ''); vv.src = it.raw;
    const out = []; let i = 0, done = false; const stop = () => { if (done) return; done = true; vv.removeAttribute('src'); try { vv.load(); } catch (_) {} };
    vv.onloadeddata = () => { try { vv.currentTime = D * .5 / N; } catch (_) { stop(); } };
    vv.onseeked = () => {
      try { const c = document.createElement('canvas'), h = 80, w = Math.round(h * (vv.videoWidth || 9) / (vv.videoHeight || 16)); c.width = w; c.height = h; c.getContext('2d').drawImage(vv, 0, 0, w, h); out.push(c.toDataURL('image/jpeg', .6)); } catch (_) {}
      fr.innerHTML = out.map(u => `<img src="${u}" alt="">`).join('');
      if (++i < N && !done) { try { vv.currentTime = D * (i + .5) / N; } catch (_) { stop(); } } else { it.frames = out; stop(); }
    };
    setTimeout(stop, 12000);
  }
  function dropItem(it) {
    if (!rv) return; const i = rv.items.indexOf(it); if (i < 0) return;
    rv.items.splice(i, 1); try { URL.revokeObjectURL(it.raw); } catch (_) {}
    if (!rv.items.length) { closeReview(); return; }
    if (rv.cur >= rv.items.length) rv.cur = rv.items.length - 1; else if (i < rv.cur) rv.cur--;
    drawReview();
  }
  function closeReview(keep) {
    if (!rv) return; const r = rv; rv = null;
    if (!keep) r.items.forEach(q => { try { URL.revokeObjectURL(q.raw); } catch (_) {} });
    const v = r.el.querySelector('.cmrbig video'); if (v) v.pause();
    r.el.classList.remove('on'); setTimeout(() => r.el.remove(), 240);
  }
  async function sendReview() {
    if (!rv || rv.busy) return; const r = rv; r.busy = 1; r.el.classList.add('busy');
    await Promise.all(r.items.map(q => q.pr));
    const id = r.id, items = r.items.filter(q => q.P);
    let cap = r.el.querySelector('.cmrcap input').value.trim().slice(0, 1000);
    if (r.input && r.input.value.trim()) r.input.value = '';
    closeReview(true);
    for (const q of items) {
      const P = q.P, k = q.k, c = newId();
      if (P.u !== q.raw) setTimeout(() => { try { URL.revokeObjectURL(q.raw); } catch (_) {} }, 2000);
      LOCAL[c] = P;
      const m = { u: 'me', t: Date.now(), x: cap || LABEL[k], a: { k, w: P.w, h: P.h }, c };
      if (k === 'vid' && P.d) m.a.d = Math.round(P.d * 10) / 10;
      if (k === 'vid' && q.long) { m.a.s = q.s; m.a.e = q.e; m.a.d = Math.round((q.e - q.s) * 10) / 10; }
      if (!cap) m.a.nc = 1; cap = '';
      pushMsg(id, m);
    }
  }
  function pushMsg(id, m) {
    const d = X().S.dm[id] || (X().S.dm[id] = { read: Date.now(), m: [] }); d.m.push(m); d.read = Date.now(); save();
    window.PLC && PLC.send(id, m);
  }

  /* ---------- voice messages + camera button (Ali 06:48Z Dec 19 "I want there to be voice messages and camera icon") ----------
     Chat bar: [camera][photos] message [send | mic]. The mic shows while the box is empty. Tap it to record:
     the bar turns into [Delete] ● 0:07 live wave [Send]. Max 2 minutes. Files go to the same private "dm" bucket (k 'aud'). */
  const canRec = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  function mount(id, root, T) {
    const bar = root.querySelector('.cinp'), S = root.querySelector('#dmS'), A = root.querySelector('#dmA');
    if (!bar || !S) return;
    if (A) {
      A.onclick = () => pick(id, T);
      const cam = document.createElement('button'); cam.className = 'dmatt dmcam'; cam.id = 'dmCam'; cam.type = 'button';
      cam.setAttribute('aria-label', 'Take a photo or video'); cam.innerHTML = CAM; cam.onclick = () => pick(id, T, true);
      A.before(cam); bar.classList.add('has2');
    }
    if (!canRec()) return;
    const mic = document.createElement('button'); mic.className = 'dmsend dmmic'; mic.id = 'dmM'; mic.type = 'button';
    mic.setAttribute('aria-label', 'Record a voice message'); mic.innerHTML = MIC; S.after(mic);
    const upd = () => bar.classList.toggle('empty', !T.value.trim());
    T.addEventListener('input', upd); S.addEventListener('click', () => setTimeout(upd, 0));
    T.addEventListener('keydown', e => { if (e.key === 'Enter') setTimeout(upd, 0); }); upd();
    mic.onclick = () => record(id, bar, T, upd);
  }

  let recNow = null;
  async function record(id, bar, T, upd) {
    if (recNow) return;
    if (!uid()) { toast('Sign in to send voice messages'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (_) { toast('Allow the microphone to send voice messages'); return; }
    const mt = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    let rec; try { rec = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 48000 } : undefined); }
    catch (_) { stream.getTracks().forEach(t => t.stop()); toast("Voice messages don't work on this phone"); return; }
    const chunks = [], lv = [], t0 = Date.now(); let ac = null, an = null, buf = null;
    try { const AC = window.AudioContext || window.webkitAudioContext; ac = new AC(); const src = ac.createMediaStreamSource(stream); an = ac.createAnalyser(); an.fftSize = 512; src.connect(an); buf = new Uint8Array(an.fftSize); } catch (_) { an = null; }
    const strip = document.createElement('div'); strip.className = 'dmrec';
    strip.innerHTML = `<button class="dmrdel" type="button" aria-label="Delete recording">${TRASH}</button><span class="dmrt"><i></i><b>0:00</b></span><span class="dmrw cmaw">${LEDS}</span><button class="dmrgo" type="button" aria-label="Send voice message">${(window.UI && UI.I && UI.I.send) || ''}</button>`;
    bar.append(strip); bar.classList.add('vrec');
    const bars = [...strip.querySelectorAll('.dmrw i')], tm = strip.querySelector('.dmrt b');
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(250);
    let fin = false;
    const tick = setInterval(() => {
      const s = (Date.now() - t0) / 1000; tm.textContent = dur(Math.floor(s));
      let l = 0.04; if (an) { an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; } l = Math.sqrt(sum / buf.length); }
      lv.push(l); const last = lv.slice(-bars.length);
      const lvl = Math.min(1, Math.sqrt(l * 6)); bars.forEach((b, i) => b.classList.toggle('on', (i + .5) / bars.length <= lvl)); /* revs with your voice */
      if (s >= 120) finish(true);
    }, 90);
    function finish(go) {
      if (fin) return; fin = true; clearInterval(tick); recNow = null;
      const secs = (Date.now() - t0) / 1000;
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop()); try { ac && ac.close(); } catch (_) {}
        strip.remove(); bar.classList.remove('vrec'); upd();
        if (!go) return;
        if (secs < 0.8 || !chunks.length) { toast('Too short. Tap the mic and talk'); return; }
        const type = (rec.mimeType || mt || 'audio/mp4').split(';')[0], ext = /webm/.test(type) ? 'webm' : /ogg/.test(type) ? 'ogg' : 'm4a';
        const blob = new Blob(chunks, { type }), c = newId();
        LOCAL[c] = { u: URL.createObjectURL(blob), f: blob, ext, type };
        pushMsg(id, { u: 'me', t: Date.now(), x: LABEL.aud, a: { k: 'aud', d: Math.round(secs * 10) / 10, v: wave(lv), nc: 1 }, c });
      };
      try { rec.state !== 'inactive' ? rec.stop() : rec.onstop(); } catch (_) { rec.onstop(); }
    }
    recNow = finish;
    strip.querySelector('.dmrdel').onclick = () => finish(false);
    strip.querySelector('.dmrgo').onclick = () => finish(true);
  }
  /* 28 bar heights 1..9 as a short string, saved with the message so both riders see the same wave */
  function wave(lv) {
    const N = 28; if (!lv.length) return '3'.repeat(N);
    const out = []; for (let i = 0; i < N; i++) { const a = Math.floor(i * lv.length / N), b = Math.max(a + 1, Math.floor((i + 1) * lv.length / N)); let m = 0, n = 0; for (let j = a; j < b && j < lv.length; j++) { m += lv[j]; n++; } out.push(n ? m / n : 0); }
    const mx = Math.max(...out, 0.02); return out.map(v => Math.max(1, Math.min(9, Math.round(Math.sqrt(v / mx) * 9)))).join('');
  }

  /* ---------- voice message playback ---------- */
  let au = null, auKey = null, auRaf = 0;
  function auEl(key) { return document.querySelector(`#dmC .cmau[data-key="${CSS.escape(key)}"]`); }
  function auPaint() {
    auRaf = 0; if (!au || !auKey) return; const el = auEl(auKey);
    if (el) { const d = au.duration && isFinite(au.duration) ? au.duration : (+el.dataset.d || 1), pr = Math.min(1, au.currentTime / d);
      el.classList.add('play'); el.style.setProperty('--pr', pr);
      el.querySelectorAll('.cmaw i').forEach((b, i, A) => b.classList.toggle('on', (i + .5) / A.length <= pr));
      const t = el.querySelector('.cmad'); if (t) t.textContent = dur(Math.floor(au.currentTime)); }
    if (!au.paused) auRaf = requestAnimationFrame(auPaint);
  }
  function auReset(key) { const el = key && auEl(key); if (!el) return; el.classList.remove('play'); el.querySelectorAll('.cmaw i.on').forEach(b => b.classList.remove('on')); const t = el.querySelector('.cmad'); if (t) t.textContent = dur(+el.dataset.d); }
  async function auToggle(el) {
    const key = el.dataset.key;
    if (au && auKey === key) { if (au.paused) { au.play().catch(() => {}); auPaint(); } else { au.pause(); el.classList.remove('play'); } return; }
    if (au) { au.pause(); auReset(auKey); }
    const c = el.dataset.c, p = el.dataset.p, L = c && LOCAL[c];
    let src = L ? L.u : fresh(p); if (!src && p) { el.classList.add('load'); await links([p]); src = fresh(p); el.classList.remove('load'); }
    if (!src) { toast('Could not play it. Check your connection'); return; }
    au = new Audio(src); auKey = key; au.playsInline = true;
    au.onended = () => { const k = auKey; au = null; auKey = null; auReset(k); };
    au.onerror = () => { const k = auKey; au = null; auKey = null; auReset(k); toast("This voice message can't play here"); };
    au.play().then(auPaint, () => { const k = auKey; au = null; auKey = null; auReset(k); });
  }

  /* ---------- upload (called by chat.js before the message row is written) ---------- */
  async function upload(id, m) {
    if (m.a.p) return true; /* already up */
    const c = sb(), me = uid(), L = LOCAL[m.c]; if (!c || !me) return false;
    if (!L) { const e = new Error('gone'); e.gone = 1; throw e; }
    const base = me + '/' + id + '/' + m.c, st = c.storage.from('dm');
    const r1 = await st.upload(base + '.' + L.ext, L.f, { contentType: L.type, upsert: true, cacheControl: '31536000' });
    if (r1.error) throw r1.error;
    let tp = null;
    if (L.tb) { const r2 = await st.upload(base + '-t.jpg', L.tb, { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' }); if (!r2.error) tp = base + '-t.jpg'; }
    m.a.p = base + '.' + L.ext; if (tp) m.a.t = tp;
    return true;
  }
  const att = m => { const a = m.a, o = { k: a.k, p: a.p, w: a.w, h: a.h }; if (a.t) o.t = a.t; if (a.d) o.d = a.d; if (a.v) o.v = String(a.v).slice(0, 40); if (a.e) { o.s = a.s || 0; o.e = a.e; } if (a.nc) o.nc = 1; if (a.k === 'aud') { delete o.w; delete o.h; } return o; };

  /* ---------- full screen viewer ---------- */
  async function view(el) {
    const k = el.dataset.k, p = el.dataset.p, c = el.dataset.c, L = c && LOCAL[c], vs = +el.dataset.s || 0, ve = +el.dataset.e || 0;
    let src = L ? L.u : fresh(p); if (!src && p) { await links([p]); src = fresh(p); }
    if (!src) { toast('Could not open it. Check your connection'); return; }
    const v = document.createElement('div'); v.className = 'cmv'; v.setAttribute('data-scroll', '');
    v.innerHTML = `<button class="cmx" type="button" aria-label="Close">${(window.UI && UI.I && UI.I.x) || '×'}</button>`
      + (k === 'vid' ? `<video src="${esc(src)}" controls autoplay playsinline></video>` : `<img src="${esc(src)}" alt="">`);
    document.body.append(v); requestAnimationFrame(() => v.classList.add('on'));
    const vd0 = v.querySelector('video');
    if (vd0 && ve) { /* trimmed video: play only the chosen minute */
      vd0.addEventListener('loadedmetadata', () => { try { vd0.currentTime = vs; } catch (_) {} });
      vd0.addEventListener('timeupdate', () => { if (vd0.currentTime > ve) { vd0.pause(); try { vd0.currentTime = vs; } catch (_) {} } else if (vd0.currentTime < vs - .3) { try { vd0.currentTime = vs; } catch (_) {} } });
    }
    const close = () => { const vd = v.querySelector('video'); if (vd) vd.pause(); v.classList.remove('on'); setTimeout(() => v.remove(), 230); };
    v.querySelector('.cmx').onclick = close;
    if (k !== 'vid') v.onclick = e => { if (e.target === v || e.target.tagName === 'IMG') close(); };
    /* swipe down to close (photos; videos keep their own controls) */
    let y0 = null; const med = v.querySelector('img,video');
    v.addEventListener('touchstart', e => { if (k === 'vid' && e.target.tagName === 'VIDEO') return; y0 = e.touches[0].clientY; }, { passive: true });
    v.addEventListener('touchmove', e => { if (y0 == null) return; const dy = Math.max(0, e.touches[0].clientY - y0); med.style.transition = 'none'; med.style.transform = `translateY(${dy}px)`; v.style.background = `rgba(0,0,0,${Math.max(.3, 1 - dy / 400)})`; }, { passive: true });
    v.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; med.style.transition = ''; if (dy > 110) close(); else { med.style.transform = ''; v.style.background = ''; } });
  }

  document.addEventListener('click', e => {
    const ap = e.target.closest && e.target.closest('#dmC .cmap');
    if (ap) { if (ap.closest('.cmsg.fail')) return; e.preventDefault(); auToggle(ap.closest('.cmau')); return; }
    const el = e.target.closest && e.target.closest('#dmC .cmed'); if (!el) return;
    if (el.closest('.cmsg.fail')) return; /* the row's tap-to-retry handles it */
    e.preventDefault(); view(el);
  });

  /* ---------- pull down in an open chat to refresh it (Ali 07:04Z Dec 19) ----------
     When the conversation is scrolled to its top, pulling down shows a spinner; let go past the line and the chat reloads. */
  const RICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  let pt = null, pBusy = false, pEl = null;
  const pInd = () => { if (!pEl || !pEl.isConnected) { pEl = document.createElement('div'); pEl.className = 'dmptr'; pEl.innerHTML = RICO; document.body.append(pEl); } return pEl; };
  const pShow = d => { const e = pInd(), k = Math.min(1, d / 70); e.style.transition = 'none'; e.style.opacity = String(k); e.style.transform = `translateY(${Math.min(d, 110) * .5 - 20}px) scale(${.6 + .4 * k})`; e.firstChild.style.transform = `rotate(${d * 3}deg)`; };
  const pHide = () => { const e = pInd(); e.style.transition = 'opacity .25s,transform .25s'; e.style.opacity = '0'; e.style.transform = 'translateY(-20px) scale(.6)'; setTimeout(() => e.classList.remove('spin'), 260); };
  document.addEventListener('touchstart', e => {
    pt = null; if (pBusy || rv || recNow || !document.getElementById('dmC')) return;
    const sb = document.getElementById('sbd'); if (!sb || sb.scrollTop > 2) return;
    if (e.target.closest && e.target.closest('.cin,.cmv,.cmr,input,button.dmhd')) return;
    pt = { y: e.touches[0].clientY, d: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', e => { if (!pt) return; const sb = document.getElementById('sbd'); pt.d = e.touches[0].clientY - pt.y; if (pt.d <= 0 || (sb && sb.scrollTop > 2)) { if (pt.d < 0) { pt = null; pHide(); } return; } pShow(pt.d); }, { passive: true });
  document.addEventListener('touchend', async () => {
    if (!pt) return; const d = pt.d; pt = null;
    if (d < 70 || !window.PLC || !PLC.reload) { pHide(); return; }
    pBusy = true; const e = pInd(); e.classList.add('spin'); e.style.transition = 'transform .2s'; e.style.transform = 'translateY(14px) scale(1)'; e.style.opacity = '1'; e.firstChild.style.transform = '';
    try { window.plHaptic && plHaptic('light'); } catch (_) {}
    try { await Promise.race([PLC.reload(), new Promise(r => setTimeout(r, 6000))]); } catch (_) {}
    pBusy = false; pHide();
  });

  function start() {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    new MutationObserver(kick).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  window.PLCM = { html, bubClass, showText, pick, mount, upload, att, icon: ICON, label: LABEL, _local: LOCAL, _urls: URLS };
})();

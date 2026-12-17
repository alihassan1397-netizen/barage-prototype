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
  const MAX_VID = 50 * 1024 * 1024, MAX_FILES = 10, LONG = 1600;
  const LABEL = { img: '📷 Photo', vid: '🎥 Video' };
  const LOCAL = {};   /* client id -> { u: preview url, t: cover url, f: file/blob to upload, tb: cover blob, ext, type } (this session only) */
  const URLS = {};    /* storage path -> { u, exp } */

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="M4.5 17.5l5-5 3.5 3.5 2.5-2.5 4 4"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="#fff"/></svg>';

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
  .cmv .cmx svg{width:22px;height:22px}`;

  /* ---------- bubble HTML (called from dmHTML in index.html) ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dur = d => { d = Math.round(d || 0); return Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0'); };
  function html(m) {
    const a = m.a; if (!a) return '';
    const L = m.c && LOCAL[m.c];
    const w = a.w || 4, h = a.h || 3, ratio = Math.max(.56, Math.min(1.8, w / h));
    const cover = a.k === 'vid' ? a.t : a.p;
    const src = L ? (a.k === 'vid' ? L.t : L.u) : (cover && URLS[cover] && URLS[cover].u);
    const ok = !!src || (a.k === 'vid' && !cover && !!a.p);
    return `<button class="cmed${ok ? ' ok' : ''}" type="button" data-k="${a.k}" data-p="${esc(a.p || '')}" data-cv="${esc(cover || '')}" data-c="${esc(m.c || '')}" style="aspect-ratio:${ratio.toFixed(3)}" aria-label="${a.k === 'vid' ? 'Play video' : 'Open photo'}">`
      + (src ? `<img src="${esc(src)}" alt="" class="in">` : cover ? '<img alt="">' : '')
      + (a.k === 'vid' ? `<i class="cmpl">${PLAY}</i>${a.d ? `<i class="cmdu">${dur(a.d)}</i>` : ''}` : '')
      + '</button>';
  }
  const bubClass = m => m.a ? ' hasm' + (m.a.nc ? ' nocap' : '') : '';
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
    const b = await toBlob(cv, .82); URL.revokeObjectURL(url);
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

  let picker = null;
  function pick(id, input) {
    if (!uid()) { toast('Sign in to send photos and videos'); return; }
    if (!picker) { picker = document.createElement('input'); picker.type = 'file'; picker.accept = 'image/*,video/*'; picker.multiple = true; picker.style.display = 'none'; document.body.append(picker); }
    picker.value = '';
    picker.onchange = async () => {
      let files = [...(picker.files || [])]; if (!files.length) return;
      if (files.length > MAX_FILES) { toast('Up to ' + MAX_FILES + ' at a time'); files = files.slice(0, MAX_FILES); }
      let cap = input ? input.value.trim().slice(0, 1000) : ''; if (input && cap) input.value = '';
      for (const f of files) {
        const k = /^video\//.test(f.type) ? 'vid' : /^image\//.test(f.type) ? 'img' : null;
        if (!k) { toast('Only photos and videos'); continue; }
        let P; try { P = k === 'img' ? await prepImage(f) : await prepVideo(f); } catch (e) { toast(e.message || 'Could not add that file'); continue; }
        const c = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        LOCAL[c] = P;
        const m = { u: 'me', t: Date.now(), x: cap || LABEL[k], a: { k, w: P.w, h: P.h }, c };
        if (k === 'vid' && P.d) m.a.d = Math.round(P.d * 10) / 10;
        if (!cap) m.a.nc = 1; cap = '';
        const d = X().S.dm[id] || (X().S.dm[id] = { read: Date.now(), m: [] }); d.m.push(m); d.read = Date.now(); save();
        window.PLC && PLC.send(id, m);
      }
    };
    picker.click();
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
  const att = m => { const a = m.a, o = { k: a.k, p: a.p, w: a.w, h: a.h }; if (a.t) o.t = a.t; if (a.d) o.d = a.d; if (a.nc) o.nc = 1; return o; };

  /* ---------- full screen viewer ---------- */
  async function view(el) {
    const k = el.dataset.k, p = el.dataset.p, c = el.dataset.c, L = c && LOCAL[c];
    let src = L ? L.u : fresh(p); if (!src && p) { await links([p]); src = fresh(p); }
    if (!src) { toast('Could not open it. Check your connection'); return; }
    const v = document.createElement('div'); v.className = 'cmv'; v.setAttribute('data-scroll', '');
    v.innerHTML = `<button class="cmx" type="button" aria-label="Close">${(window.UI && UI.I && UI.I.x) || '×'}</button>`
      + (k === 'vid' ? `<video src="${esc(src)}" controls autoplay playsinline></video>` : `<img src="${esc(src)}" alt="">`);
    document.body.append(v); requestAnimationFrame(() => v.classList.add('on'));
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
    const el = e.target.closest && e.target.closest('#dmC .cmed'); if (!el) return;
    if (el.closest('.cmsg.fail')) return; /* the row's tap-to-retry handles it */
    e.preventDefault(); view(el);
  });

  function start() {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    new MutationObserver(kick).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  window.PLCM = { html, bubClass, showText, pick, upload, att, icon: ICON, label: LABEL, _local: LOCAL, _urls: URLS };
})();

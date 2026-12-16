/* Pitlean admin picture editing (Ali 06:47Z Dec 16).
   Any <img data-adm="key"> in the app can be replaced by the admin (@alighoxt). Admins see a yellow
   "Change photo" button on it; the new picture is uploaded to storage and saved in public.site_media,
   so every rider sees it. Everyone else just gets the saved picture (cached locally for instant paint). */
(function () {
  'use strict';
  const CFG = window.PITLEAN_CONFIG || {};
  const MEDIA = (CFG.supabaseUrl || '') + '/storage/v1/object/public/media/';
  const CK = 'pl:sitemedia';
  const sb = () => window.PL && PL.client;
  let map = {}; try { map = JSON.parse(localStorage.getItem(CK) || '{}') || {}; } catch (_) {}
  let admin = false;

  const css = document.createElement('style');
  css.textContent = `
  .admpk{position:absolute;top:12px;left:12px;z-index:3;display:inline-flex;align-items:center;gap:6px;border:0;border-radius:999px;
    padding:8px 12px;background:#f2b705;color:#111;font:700 13px/1 var(--sans,Inter,system-ui);letter-spacing:-.005em;
    box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:pointer;-webkit-tap-highlight-color:transparent}
  .admpk:active{transform:scale(.96)}
  .admpk svg{width:15px;height:15px}
  .admpk.busy{opacity:.7;pointer-events:none}
  .admmn{position:absolute;top:52px;left:12px;z-index:4;background:#1a1a1e;border:1px solid rgba(255,255,255,.12);border-radius:16px;
    overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.5);min-width:190px}
  .admmn button{display:block;width:100%;text-align:left;border:0;background:none;color:#fff;font:600 14px/1 var(--sans,Inter,system-ui);padding:14px 16px}
  .admmn button+button{border-top:1px solid rgba(255,255,255,.08)}
  .admmn button.rd{color:#ff6b7d}`;
  document.head.appendChild(css);

  const CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const ok = u => typeof u === 'string' && u.startsWith(MEDIA);

  function apply(root) {
    (root || document).querySelectorAll('img[data-adm]').forEach(img => {
      const k = img.dataset.adm;
      if (!img.dataset.admDef) img.dataset.admDef = img.getAttribute('src') || '';
      const want = ok(map[k]) ? map[k] : img.dataset.admDef;
      if (img.getAttribute('src') !== want) img.setAttribute('src', want);
      const host = img.parentElement;
      const btn = host && host.querySelector(':scope > .admpk');
      if (admin && host && !btn) addBtn(host, img);
      if (!admin && btn) btn.remove();
    });
  }

  function addBtn(host, img) {
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'admpk'; b.setAttribute('data-keep-pop', '');
    b.innerHTML = CAM + '<span>Change photo</span>';
    b.onclick = e => {
      e.stopPropagation(); e.preventDefault();
      const open = host.querySelector(':scope > .admmn'); if (open) { open.remove(); return; }
      if (!ok(map[img.dataset.adm])) return pick(img, b);
      const m = document.createElement('div'); m.className = 'admmn';
      m.innerHTML = '<button type="button" data-n>Choose new photo</button><button type="button" class="rd" data-d>Use original photo</button>';
      m.onclick = ev => ev.stopPropagation();
      m.querySelector('[data-n]').onclick = () => { m.remove(); pick(img, b); };
      m.querySelector('[data-d]').onclick = () => { m.remove(); reset(img.dataset.adm, b); };
      host.appendChild(m);
      setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }), 0);
    };
    host.appendChild(b);
  }

  function pick(img, b) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) save(img.dataset.adm, f, b); };
    inp.click();
  }

  /* shrink to max 1800px wide webp (jpeg fallback) so it stays under the 3 MB bucket limit */
  function shrink(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const s = Math.min(1, 1800 / im.naturalWidth), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(bl => bl && bl.type === 'image/webp' ? res(bl) : c.toBlob(b2 => b2 ? res(b2) : rej(new Error('image')), 'image/jpeg', .86), 'image/webp', .86);
      };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That file is not a picture')); };
      im.src = u;
    });
  }

  const say = t => { try { (window.toast || alert)(t); } catch (_) {} };

  async function save(key, file, b) {
    const c = sb(), me = PL.user && PL.user.id; if (!c || !me) return say('Sign in first');
    b.classList.add('busy'); const lb = b.querySelector('span'); lb.textContent = 'Uploading…';
    try {
      const blob = await shrink(file);
      const path = `${me}/site/${key}-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const up = await c.storage.from('media').upload(path, blob, { cacheControl: '31536000', upsert: false, contentType: blob.type });
      if (up.error) throw up.error;
      const url = MEDIA + path;
      const r = await c.from('site_media').upsert({ key, url, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
      map[key] = url; store(); apply(); say('Photo updated for everyone');
    } catch (e) { say('Could not change photo: ' + ((e && e.message) || 'try again')); }
    b.classList.remove('busy'); lb.textContent = 'Change photo';
  }

  async function reset(key, b) {
    const c = sb(); if (!c) return;
    b.classList.add('busy');
    const r = await c.from('site_media').delete().eq('key', key);
    b.classList.remove('busy');
    if (r.error) return say('Could not reset: ' + r.error.message);
    delete map[key]; store(); apply(); say('Original photo back');
  }

  function store() { try { localStorage.setItem(CK, JSON.stringify(map)); } catch (_) {} }

  async function load() {
    const c = sb(); if (!c) return;
    const { data, error } = await c.from('site_media').select('key,url');
    if (error || !data) return;
    map = {}; data.forEach(r => { if (ok(r.url)) map[r.key] = r.url; }); store(); apply();
  }

  /* keep newly drawn screens in step */
  let q = 0;
  new MutationObserver(() => { if (!q) q = requestAnimationFrame(() => { q = 0; apply(); }); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => apply());

  if (window.PL && PL.ready) PL.ready.then(async () => {
    load();
    try { const { data } = await sb().rpc('is_admin'); admin = !!data; } catch (_) {}
    apply();
    setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120000);
  });
  window.PLAdmin = { isAdmin: () => admin, reload: load, src: (k, def) => ok(map[k]) ? map[k] : def };
})();

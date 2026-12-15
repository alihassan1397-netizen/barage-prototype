/* Pitlean: share the song you're listening to (Ali, Dec 15). Real data only: the rider pastes an
   Apple Music or Spotify link (or types song + artist). Other riders see it on the Live card and
   profile while that rider is Visible on the Live map, for up to 3 hours. Automatic "now playing"
   comes with the iPhone app. */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const on = () => !!(window.PL && PL.user);
  const MAX_MS = 3 * 3600e3;
  const SRC = { apple: ['Apple Music', '#fa2d48'], spotify: ['Spotify', '#1ed760'] };
  const e = s => (X().esc ? X().esc(s) : String(s == null ? '' : s));

  function srcOf(u) {
    try { const h = new URL(u).hostname; if (/(^|\.)music\.apple\.com$/.test(h)) return 'apple'; if (/(^|\.)open\.spotify\.com$/.test(h) || h === 'spotify.link') return 'spotify'; } catch (_) {}
    return '';
  }
  const okUrl = u => typeof u === 'string' && u.length < 400 && /^https:\/\//.test(u) && !!srcOf(u);
  const fresh = n => n && n.t && n.at && Date.now() - n.at < MAX_MS;
  const mine = () => { const n = X().S && X().S.me && X().S.me.np; return fresh(n) ? n : null; };

  /* what other riders see */
  function clean(n) {
    if (!n || typeof n !== 'object' || typeof n.t !== 'string' || !n.t.trim()) return null;
    const o = { t: n.t.slice(0, 80), a: typeof n.a === 'string' ? n.a.slice(0, 80) : '', at: +n.at || 0 };
    if (okUrl(n.url)) { o.url = n.url; o.src = srcOf(n.url); } else o.src = n.src === 'spotify' ? 'spotify' : 'apple';
    return fresh(o) ? o : null;
  }
  function np(id) {
    const r = (X().RIDERS || []).find(x => x.id === id); if (!r || !r.np) return null;
    const n = clean(r.np); if (!n) return null;
    if (!(window.PLL && PLL.has && PLL.has(id))) return null; /* only while they're Visible on the Live map */
    return n;
  }
  function hook() {
    const S0 = window.PLS; if (!S0 || S0._np) return; S0._np = 1;
    const p0 = S0.pubExtra, r0 = S0.riderExtra;
    S0.pubExtra = S => { const o = p0(S); const n = S && S.me && fresh(S.me.np) ? S.me.np : null; o.np = n ? { t: n.t, a: n.a || '', url: n.url || '', src: n.src, at: n.at } : null; return o; };
    S0.riderExtra = p => ({ ...r0(p), np: p && p.np ? clean(p.np) : null });
  }

  /* the card's button and the share sheet */
  const NOTE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
  function btn() {
    const n = mine();
    return `<button type="button" class="npt${n ? ' on' : ''}" aria-label="Share a song">${NOTE}${n ? 'Sharing · ' + e(n.t) : 'Share a song'}</button>`;
  }
  function settingsHTML() {
    const n = mine();
    return `<h2>Share a song</h2><div class="plmu">${n ? `<div class="cur"><b>${e(n.t)}</b><span>${e(n.a || '')}${n.url ? ' · ' + SRC[n.src][0] : ''}</span></div>` : '<p class="note" style="margin:0 0 8px">Nothing shared right now.</p>'}
      <div class="row" style="gap:8px"><button class="btn pri" type="button" data-plmu="set">${n ? 'Change song' : 'Share a song'}</button>${n ? '<button class="btn" type="button" data-plmu="off">Stop sharing</button>' : ''}</div></div>
      <p class="note">Paste a song link from Apple Music or Spotify. Riders see it on your Live card and profile while you're Visible, for up to 3 hours. Never in Ghost mode. Automatic "now playing" comes with the iPhone app.</p>`;
  }
  function fromLink(u, T, A) {
    const s = srcOf(u); if (!s) return;
    if (s === 'apple') {
      try { const p = new URL(u).pathname.split('/').filter(Boolean); const i = p.findIndex(x => x === 'song' || x === 'album'); const slug = i >= 0 ? p[i + 1] : '';
        if (slug && !T.value) T.value = decodeURIComponent(slug).replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()); } catch (_) {}
    } else if (/open\.spotify\.com/.test(u)) {
      fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(u)).then(r => r.ok ? r.json() : null).then(j => { if (j && j.title && !T.value) T.value = String(j.title).slice(0, 80); }).catch(() => {});
    }
  }
  function sheetOpen() {
    const n = mine() || {};
    sheet(`<div class="sh"><h3>Share a song</h3><button class="ibtn glass" id="sx" type="button" aria-label="Close">${X().ICO.x}</button></div>
      <div class="plmu f"><label>Apple Music or Spotify link<input id="mU" type="url" inputmode="url" placeholder="https://music.apple.com/…" value="${e(n.url || '')}" autocomplete="off"></label>
      <label>Song<input id="mT" maxlength="80" placeholder="Song name" value="${e(n.t || '')}" autocomplete="off"></label>
      <label>Artist<input id="mA" maxlength="80" placeholder="Artist" value="${e(n.a || '')}" autocomplete="off"></label>
      <p class="note">In Apple Music or Spotify, tap ••• on the song, then Share and Copy Link, and paste it here.</p>
      <button class="btn pri wide" id="mS" type="button">Share with riders</button>${n.t ? '<button class="btn wide" id="mO" type="button" style="margin-top:8px">Stop sharing</button>' : ''}</div>`, m => {
      const U = m.querySelector('#mU'), T = m.querySelector('#mT'), A = m.querySelector('#mA');
      m.querySelector('#sx').onclick = closeSheet;
      U.addEventListener('input', () => fromLink(U.value.trim(), T, A));
      U.addEventListener('paste', () => setTimeout(() => fromLink(U.value.trim(), T, A), 0));
      m.querySelector('#mS').onclick = () => {
        const u = U.value.trim(), t = T.value.trim(), a = A.value.trim();
        if (u && !okUrl(u)) { toast('Paste a link from Apple Music or Spotify'); return; }
        if (!t) { toast('Add the song name'); return; }
        set({ t, a, url: u, src: u ? srcOf(u) : 'apple', at: Date.now() }); closeSheet();
        toast((X().S.me.live || {}).on ? 'Riders on the Live map can see your song' : "Shared. Riders see it once you're Visible");
      };
      const O = m.querySelector('#mO'); if (O) O.onclick = () => { set(null); closeSheet(); toast('Song hidden'); };
    });
  }
  function set(n) {
    const S = X().S; if (!S) return; S.me.np = n; S.me.npSrc = n ? (n.src || 'apple') : 'off'; save();
    try { render(); } catch (_) {}
  }
  document.addEventListener('click', ev => {
    if (!on()) return;
    const t = ev.target.closest && ev.target.closest('.npt, [data-plmu]'); if (!t) return;
    ev.stopPropagation(); ev.preventDefault();
    if (t.dataset.plmu === 'off') { set(null); toast('Song hidden'); try { settings(); } catch (_) {} return; }
    sheetOpen();
  }, true);
  const st = document.createElement('style');
  st.textContent = `.plmu .cur{padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.04);margin:0 0 10px}.plmu .cur b{display:block;font-size:16px}.plmu .cur span{color:var(--mut);font-size:13px}
  .plmu.f label{display:block;font-size:13px;color:var(--mut);margin:0 0 10px}.plmu.f input{display:block;width:100%;margin-top:6px;height:46px;border-radius:12px;border:1px solid var(--line2,#2a2a30);background:rgba(255,255,255,.04);color:var(--ink,#fff);padding:0 12px;font:inherit;font-size:16px}`;
  document.head.append(st);
  hook(); setTimeout(hook, 500);
  window.PLM = { np, btn, settingsHTML, sheet: sheetOpen, hook };
})();

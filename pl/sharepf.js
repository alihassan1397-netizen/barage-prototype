/* Pitlean: share a rider profile (Ali 06:48Z Dec 19, "share profiles on people's profiles").
   - Round share button top right on every rider profile (and on your own profile bar).
   - Tap = small sheet with a profile card + link: Share… (phone share sheet), WhatsApp, Copy link.
   - Link https://pitlean.com/map/?r=<username> opens the app (phones and computers) straight on that profile,
     after sign-in when the person isn't signed in yet. */
(function () {
  const X = () => window.PLX || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5v11M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/></svg>';
  const WA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2.5a9.4 9.4 0 0 0-8.1 14.2L2.6 21.4l4.8-1.3A9.4 9.4 0 1 0 12 2.5zm0 17.2c-1.5 0-2.9-.4-4.1-1.1l-.3-.2-2.8.8.8-2.8-.2-.3A7.8 7.8 0 1 1 12 19.7zm4.3-5.8c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.4 6.4 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.7-1.7c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.4-.2z"/></svg>';
  const LINK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>';

  const link = h => 'https://pitlean.com/map/?r=' + encodeURIComponent(String(h || '').replace(/^@/, ''));
  const toast = t => (X().toast || window.toast || (() => {}))(t);
  function copy(t) {
    const ok = () => toast('Profile link copied');
    const fb = () => { const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; document.body.append(x); x.select(); try { document.execCommand('copy'); } catch (_) {} x.remove(); ok(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
  }

  /* r: {handle, name, av (html), mine} */
  function open(r) {
    if (!r || !r.handle) { toast('This rider has no username yet'); return; }
    document.querySelector('.plshp')?.remove();
    const url = link(r.handle), nm = r.name || ('@' + r.handle);
    const text = r.mine ? 'Ride with me on Pitlean' : `Check out ${nm} on Pitlean`;
    const el = document.createElement('div'); el.className = 'plshp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Share profile'); el.setAttribute('data-scroll', '');
    el.innerHTML = `<i class="plshbg"></i><div class="plshc"><span class="plshgrab"></span>
      <b class="plsht">${r.mine ? 'Share your profile' : 'Share profile'}</b>
      <div class="plshcard"><span class="plshav">${r.av || ''}</span><span class="plshn"><b>${esc(nm)}</b><span>@${esc(r.handle)}</span></span></div>
      <button class="plshurl" type="button" data-a="copy">${LINK}<span>${esc(url.replace(/^https:\/\//, ''))}</span></button>
      <div class="plshbtns">${navigator.share ? `<button class="btn pri" type="button" data-a="sys">${ICON}Share</button>` : ''}
        <a class="btn" href="https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}" target="_blank" rel="noopener" data-a="wa">${WA}WhatsApp</a>
        <button class="btn" type="button" data-a="copy">${LINK}Copy link</button></div></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    window.plHaptic && plHaptic('tick');
    const close = () => { if (el._c) return; el._c = 1; el.classList.remove('on'); setTimeout(() => el.remove(), 260); };
    el.querySelector('.plshbg').onclick = close;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'copy') { copy(url); close(); }
      else if (a === 'sys') navigator.share({ title: nm + ' on Pitlean', text, url }).then(close, () => {});
      else if (a === 'wa') setTimeout(close, 300);
    });
    /* swipe the card down to close */
    const c = el.querySelector('.plshc'); let y0 = null, dy = 0;
    c.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dy = 0; c.style.transition = 'none'; }, { passive: true });
    c.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); c.style.transform = `translateY(${dy}px)`; }, { passive: true });
    c.addEventListener('touchend', () => { if (y0 == null) return; y0 = null; c.style.transition = ''; c.style.transform = ''; if (dy > 80) close(); });
  }
  const btn = (id, label) => `<button class="ibtn glass plshb" id="${id}" type="button" aria-label="${esc(label || 'Share profile')}">${ICON}</button>`;

  /* ---------- opening a shared link: ?r=<username> ---------- */
  function wanted() { try { const h = new URLSearchParams(location.search).get('r'); return h ? h.replace(/^@/, '').trim().toLowerCase() : ''; } catch (_) { return ''; } }
  function clear() { try { const u = new URL(location.href); u.searchParams.delete('r'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); } catch (_) {} }
  async function follow() {
    const h = wanted(); if (!h) return;
    if (window.PL && PL.ready) { try { await PL.ready; } catch (_) {} }
    const t0 = Date.now(); let pulled = false;
    while (Date.now() - t0 < 15000) {
      const x = X(), S = x.S, L = x.RIDERS;
      if (S && L && typeof riderPage === 'function' && !document.getElementById('plBoot') && !document.getElementById('plLa')) {
        if (String(S.me && S.me.handle || '').toLowerCase() === h) { clear(); x.go && x.go('riders'); return; }
        const r = L.find(o => String(o.handle || '').toLowerCase() === h);
        if (r) { clear(); setTimeout(() => riderPage(r.id), 250); return; }
        if (!pulled && window.PL && PL.riders) {
          pulled = true;
          try { const all = await PL.riders(); const f = (all || []).find(o => String(o.handle || '').toLowerCase() === h); if (f && !L.some(o => o.id === f.id)) L.push(f); } catch (_) {}
          continue;
        }
      }
      await new Promise(r => setTimeout(r, 400));
    }
    clear(); if (window.PL && PL.user) toast('Could not find @' + h + ' on Pitlean');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', follow); else follow();

  window.PLShare = { open, btn, link };
})();

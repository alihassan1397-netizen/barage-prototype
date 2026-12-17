/* Pitlean chats: swipe a message bubble left for Message info (Ali Dec 17, like WhatsApp):
   your messages show Seen / Delivered / Sent times, theirs show Sent / Received / Read by you.
   Times come from dm_messages.created_at, delivered_at, read_at (kept on the message as t, dl, rt by pl/chat.js).
   window.PLMI.open(peerId, msgEl) opens it from code (e.g. a menu). */
(function () {
  'use strict';
  const X = () => window.PLX || {};
  const OPEN_AT = 62, MAX = 96;

  const css = `
  #dmC .cmsg{position:relative}
  #dmC .cmsg.miSw{transition:none!important}
  #dmC .cmsg.miBack{transition:transform .3s cubic-bezier(.22,1,.36,1)!important}
  #dmC .cmsg .miHint{position:absolute;right:-44px;top:50%;width:30px;height:30px;margin-top:-15px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.12);color:#fff;opacity:0;transform:scale(.4);transition:opacity .15s,transform .2s cubic-bezier(.22,1.4,.36,1),background .15s;pointer-events:none}
  #dmC .cmsg .miHint.go{background:#fff;color:#111;transform:scale(1)!important}
  #dmC .cmsg .miHint svg{width:17px;height:17px}
  .plmi{position:fixed;inset:0;z-index:8800;background:#0c0c0e;color:#fff;display:flex;flex-direction:column;transform:translateX(100%);transition:transform .34s cubic-bezier(.22,1,.36,1);font-family:var(--sans,-apple-system,system-ui,sans-serif)}
  .plmi.on{transform:none}
  .plmi .mih{display:flex;align-items:center;gap:6px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 10px;border-bottom:.5px solid rgba(255,255,255,.08)}
  .plmi .mih button{background:none;border:0;color:#fff;width:40px;height:40px;display:grid;place-items:center;border-radius:50%}
  .plmi .mih button:active{background:rgba(255,255,255,.08)}
  .plmi .mih svg{width:24px;height:24px}
  .plmi .mih b{font-size:18px;font-weight:700;letter-spacing:-.01em}
  .plmi .mib{flex:1;overflow:auto;padding:22px 16px 40px;-webkit-overflow-scrolling:touch}
  .plmi .mipv{display:flex;flex-direction:column;padding:18px 14px;border-radius:22px;background:radial-gradient(120% 140% at 50% 0%,#1c1c21,#121215);margin-bottom:22px;pointer-events:none}
  .plmi .mipv .cmsg{animation:none!important;max-width:86%;margin:0!important;transform:none!important}
  .plmi .mipv .cmsg .miHint,.plmi .mipv .fxl{display:none}
  .plmi .mipv .cbub em{display:block!important;align-self:flex-end;margin-top:4px;font:500 11.5px/1 var(--sans,system-ui)!important;font-style:normal!important;color:rgba(255,255,255,.55)!important}
  .plmi .mipv .cbub img,.plmi .mipv .cbub video{max-height:260px}
  .plmi .mic{background:#17171a;border-radius:18px;overflow:hidden}
  .plmi .mir{display:flex;align-items:center;gap:14px;padding:15px 16px}
  .plmi .mir+.mir{border-top:.5px solid rgba(255,255,255,.07)}
  .plmi .mir .ic{width:34px;height:34px;border-radius:11px;background:rgba(255,255,255,.07);display:grid;place-items:center;flex:none;color:#fff}
  .plmi .mir .ic .pltk{height:14px;margin:0}
  .plmi .mir .tx{flex:1;min-width:0}
  .plmi .mir .tx b{display:block;font-size:16px;font-weight:600}
  .plmi .mir .tx span{display:block;font-size:14px;color:rgba(255,255,255,.55);margin-top:3px}
  .plmi .mir.no .tx span{color:rgba(255,255,255,.3)}
  .plmi .mir.seen .tx b{color:#62d2ff}
  .plmi .minote{font-size:12.5px;color:rgba(255,255,255,.4);padding:12px 6px 0;line-height:1.4}`;

  const icInfo = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>';
  const icBack = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const icIn = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
  const icEye = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const tm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?(AM|PM)$/i, (_, a) => ' ' + a.toLowerCase());
  function when(ms) {
    if (!ms) return null;
    const d = new Date(ms), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1);
    const same = (a, b) => a.toDateString() === b.toDateString();
    const day = same(d, n) ? 'Today' : same(d, y) ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' });
    return day + ' at ' + tm(d);
  }
  const conv = id => (X().S && X().S.dm || {})[id];
  const curChat = () => { const h = document.querySelector('.dmsh[data-dm]'); return h && document.getElementById('dmC') ? h.dataset.dm : null; };
  const findMsg = (id, el) => { const d = conv(id); if (!d) return null; const i = el.dataset.i, c = el.dataset.c; return d.m.find(m => (i && String(m.id) === i) || (c && m.c === c)) || null; };
  const ico = st => window.PLTK ? PLTK.svg(st) : '';

  function rows(m, peerName) {
    const row = (cls, ic, title, ms, none) => `<div class="mir ${cls}${ms ? '' : ' no'}"><div class="ic">${ic}</div><div class="tx"><b>${title}</b><span>${ms ? when(ms) : none}</span></div></div>`;
    if (m.u === 'me') {
      if (m.f) return row('', ico('sending'), 'Not sent', 0, 'Tap the message to try again');
      if (m.p || !m.id) return row('', ico('sending'), 'Sending', 0, 'Waiting for a connection…');
      return row(m.rt ? 'seen' : '', ico('seen'), 'Seen', m.rt, 'Not seen yet') +
        row('', ico('dlv'), 'Delivered', m.dl, 'Not delivered yet') +
        row('', ico('sent'), 'Sent', m.t, '');
    }
    return row('', ico('sent'), 'Sent by ' + esc(peerName), m.t, '') +
      row('', icIn, 'Received', m.dl || m.t, '') +
      row('', icEye, 'Read by you', m.rt, 'Not read yet');
  }

  let page = null;
  function close() {
    if (!page) return; const p = page; page = null; clearInterval(p._t);
    p.classList.remove('on'); setTimeout(() => p.remove(), 360);
  }
  function open(peerId, el) {
    const m = findMsg(peerId, el); if (!m) return;
    close();
    const r = (X().RIDERS || []).find(x => x.id === peerId), name = r ? r.name : 'rider';
    const pv = el.cloneNode(true); pv.classList.remove('gn', 'gc', 'miSw', 'miBack', 'held', 'lift'); pv.style.transform = '';
    pv.querySelectorAll('.miHint').forEach(x => x.remove());
    const p = document.createElement('div'); p.className = 'plmi'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Message info'); p.dataset.scroll = '1';
    p.innerHTML = `<div class="mih"><button type="button" aria-label="Back">${icBack}</button><b>Message info</b></div><div class="mib" data-scroll><div class="mipv"></div><div class="mic"></div>${m.u === 'me' ? `<div class="minote">${window.PLR && PLR.st(peerId) === 'out' ? `This is a chat request. Seen shows once ${esc(name)} accepts it. ` : ''}Delivered means it reached ${esc(name)}'s phone. Seen means they opened the chat.</div>` : ''}</div>`;
    p.querySelector('.mipv').append(pv);
    const draw = () => { const k = [m.p, m.f, m.id, m.dl, m.rt].join(); if (k === p._k) return; p._k = k; p.querySelector('.mic').innerHTML = rows(m, name);
      const em = pv.querySelector('.cbub em'); if (em && m.u === 'me' && window.PLTK && !m.f) { const old = em.querySelector('.pltk'); old && old.remove(); em.insertAdjacentHTML('beforeend', PLTK.svg(PLTK.state(m))); } };
    draw(); p._t = setInterval(draw, 800);
    p.querySelector('.mih button').onclick = close;
    /* swipe right (or from the left edge) to go back */
    let sx = null, sy = 0, on = false;
    p.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; on = false; }, { passive: true });
    p.addEventListener('touchmove', e => { if (sx == null) return; const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (!on) { if (dx > 12 && dx > Math.abs(dy) * 1.3) { on = true; p.style.transition = 'none'; } else if (Math.abs(dy) > 12 || dx < -12) { sx = null; return; } else return; }
      e.preventDefault(); p.style.transform = `translateX(${Math.max(0, dx)}px)`; }, { passive: false });
    const end = e => { if (sx == null) return; const dx = (e.changedTouches ? e.changedTouches[0].clientX : sx) - sx; sx = null; if (!on) return; on = false; p.style.transition = ''; p.style.transform = '';
      if (dx > 90) close(); };
    p.addEventListener('touchend', end); p.addEventListener('touchcancel', () => { sx = null; on = false; p.style.transition = ''; p.style.transform = ''; });
    document.body.append(p); page = p;
    requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('on')));
    try { window.plHaptic && plHaptic('light'); } catch (_) {}
  }

  /* ---------- swipe a bubble left ---------- */
  let sw = null;
  const pick = t => t && t.closest && t.closest('#dmC .cmsg[data-i],#dmC .cmsg[data-c]');
  function begin(x, y, target) {
    const el = pick(target); if (!el || el.classList.contains('dmtyp') || document.querySelector('.plcx')) return;
    sw = { el, x, y, on: false, dx: 0, go: false };
  }
  function move(x, y, ev) {
    if (!sw) return; const dx = x - sw.x, dy = y - sw.y;
    if (!sw.on) {
      if (dx < -10 && -dx > Math.abs(dy) * 1.3) {
        sw.on = true; sw.el.classList.remove('miBack'); sw.el.classList.add('miSw');
        let h = sw.el.querySelector('.miHint'); if (!h) { h = document.createElement('i'); h.className = 'miHint'; h.innerHTML = icInfo; sw.el.append(h); } sw.h = h;
      } else if (Math.abs(dy) > 10 || dx > 10) { sw = null; return; } else return;
    }
    if (ev && ev.cancelable) ev.preventDefault();
    let d = Math.min(0, dx); if (d < -MAX) d = -MAX - (-d - MAX) * .25; /* rubber band past the max */
    sw.dx = d; sw.el.style.transform = `translateX(${d}px)`;
    const p = Math.min(1, -d / OPEN_AT); sw.h.style.opacity = p; sw.h.style.transform = `scale(${.4 + .6 * p})`;
    const go = -d >= OPEN_AT; if (go !== sw.go) { sw.go = go; sw.h.classList.toggle('go', go); if (go) try { window.plHaptic && plHaptic('tick'); } catch (_) {} }
  }
  function finish() {
    if (!sw) return; const s = sw; sw = null; if (!s.on) return;
    s.el.classList.remove('miSw'); s.el.classList.add('miBack'); s.el.style.transform = '';
    if (s.h) { s.h.style.opacity = 0; s.h.style.transform = ''; s.h.classList.remove('go'); }
    setTimeout(() => { s.el.classList.remove('miBack'); s.h && s.h.remove(); }, 320);
    if (s.go) { const id = curChat(); id && open(id, s.el); }
    /* the tap that ends a swipe must not open a photo or retry a message */
    const eat = e => { e.stopPropagation(); e.preventDefault(); }; document.addEventListener('click', eat, true); setTimeout(() => document.removeEventListener('click', eat, true), 60);
  }
  document.addEventListener('touchstart', e => { sw = null; if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.target); }, { capture: true, passive: true });
  document.addEventListener('touchmove', e => { if (sw) move(e.touches[0].clientX, e.touches[0].clientY, e); }, { capture: true, passive: false });
  document.addEventListener('touchend', finish, true);
  document.addEventListener('touchcancel', () => { if (sw) { sw.go = false; finish(); } }, true);
  /* mouse drag on a computer */
  document.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0) return; begin(e.clientX, e.clientY, e.target); }, true);
  document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && sw) move(e.clientX, e.clientY, e); }, true);
  document.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') finish(); }, true);
  /* closing the chat closes its info page */
  setInterval(() => { if (page && !document.getElementById('dmC')) close(); }, 700);

  const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).append(st);
  window.PLMI = { open(peerId, el) { open(peerId, el); }, close, when };
})();

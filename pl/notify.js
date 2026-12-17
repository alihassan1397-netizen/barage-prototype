/* Pill notifications (Ali 10:25Z Dec 17). One small pill at the top for every notice in the app
   (toasts, the old bottom pill, Offline / Syncing / All synced).
   - Floats over the app: it never pushes the screen down. A small, temporary dark shade sits
     behind it so it is easy to read on any background (style: html[data-pn] a | b | c).
   - Sync pills (Offline / Back online) are short; other pills stay about 5 s, then go by themselves.
   - Touch and hold: it stays put while your finger is on it.
   - Tap: pins it (stays until you tap again or throw it away).
   - Grab and throw it up: dismissed.
   - During a ride every pill shows for 3 seconds, then goes.
   API: plNote(text, {kind:'info'|'ok'|'warn'|'sync'|'', ms, sub}) ; plNote.hide() */
(function () {
  'use strict';
  const H = document.documentElement;
  if (!H.dataset.pn) H.dataset.pn = (function () { try { return localStorage.getItem('pl:pn') || 'b'; } catch (_) { return 'b'; } })();
  const css = document.createElement('style');
  css.textContent = `
#plNs{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:2147483000;width:max-content;max-width:calc(100vw - 32px);
  touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent;outline:none;-webkit-user-select:none;cursor:grab;
  transform:translate(-50%,calc(-100% - 30px)) scale(.94);opacity:0;pointer-events:none;
  transition:transform .5s cubic-bezier(.2,1.1,.3,1),opacity .28s}
#plNs .pb{position:relative;display:flex;align-items:center;gap:8px;min-height:34px;padding:8px 15px 8px 12px;box-sizing:border-box;border-radius:18px;
  background:rgba(20,20,23,.95);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
  color:#fff;font:600 13.5px/1.25 Inter,system-ui,sans-serif;text-align:left;box-shadow:inset 0 0 0 1px rgba(255,255,255,.09);transition:box-shadow .3s}
#plNs.pn-on{transform:translate(-50%,0);opacity:1;pointer-events:auto}
#plNs.pn-drag{transition:none}
#plNs.pn-held{transform:translate(-50%,var(--dy,0px)) scale(1.04)}
#plNs.pn-pin .pb{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55)}
#plNs.pn-out{transition:transform .32s cubic-bezier(.4,0,1,1),opacity .32s;transform:translate(-50%,calc(-100% - 140px)) scale(.9);opacity:0}
#plNs .t{min-width:0;white-space:normal;overflow-wrap:anywhere}
#plNs small{font-weight:500;opacity:.6;font-size:12.5px}
#plNs i.d{width:8px;height:8px;border-radius:50%;flex:none;background:#f5a524;box-shadow:0 0 0 3px rgba(245,165,36,.18)}
#plNs.k-ok i.d{background:#1fae55;box-shadow:0 0 0 3px rgba(31,174,85,.2)}
#plNs.k-info i.d{background:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.16)}
#plNs.k-sync i.d{background:transparent;box-shadow:none;border:2px solid rgba(255,255,255,.25);border-top-color:#fff;width:11px;height:11px;animation:plNsR .8s linear infinite}
@keyframes plNsR{to{transform:rotate(360deg)}}
/* the dark shade behind it: small, and only while it shows */
#plNs::before{content:"";position:absolute;pointer-events:none;opacity:0;transition:opacity .35s}
#plNs.pn-on::before{opacity:1}
#plNsh{position:fixed;left:0;right:0;top:0;height:calc(env(safe-area-inset-top,0px) + 84px);z-index:2147482999;pointer-events:none;opacity:0;transition:opacity .35s;
  background:linear-gradient(rgba(0,0,0,.8),rgba(0,0,0,.52) 55%,transparent);display:none}
/* A  Halo: a soft black glow hugging the pill */
html[data-pn=a] #plNs::before{inset:-30px -60px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.9) 45%,rgba(0,0,0,.6) 70%,transparent)}
/* B  Top shade: a short dark band fades in across the top of the screen */
html[data-pn=b] #plNsh{display:block}
html[data-pn=b] #plNsh.pn-on{opacity:1}
html.desk #plNsh{display:none!important}
/* C  Shadow below: a dark oval shadow under the pill, as if it floats */
html[data-pn=c] #plNs::before{left:4%;right:4%;top:50%;height:44px;border-radius:50%;background:rgba(0,0,0,.95);filter:blur(10px)}
html[data-pn=c] #plNs .pb{box-shadow:inset 0 0 0 1px rgba(255,255,255,.09),0 10px 22px rgba(0,0,0,.55)}`;
  document.head.appendChild(css);

  let el = null, sh = null, shT = 0, hideT = 0, left = 0, until = 0, pinned = false, cur = '';
  const riding = () => document.body && document.body.classList.contains('recup');
  function mk() {
    if (el) return el;
    el = document.createElement('div'); el.id = 'plNs'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    sh = document.createElement('div'); sh.id = 'plNsh'; H.appendChild(sh); H.appendChild(el);
    let y0 = null, t0 = 0, dy = 0, lastY = 0, lastT = 0, vy = 0, moved = false;
    el.addEventListener('pointerdown', e => {
      y0 = lastY = e.clientY; t0 = lastT = performance.now(); dy = 0; vy = 0; moved = false;
      pause(); el.classList.add('pn-held', 'pn-drag'); el.style.setProperty('--dy', '0px');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    el.addEventListener('pointermove', e => {
      if (y0 == null) return;
      const now = performance.now(); vy = (e.clientY - lastY) / Math.max(1, now - lastT); lastY = e.clientY; lastT = now;
      dy = e.clientY - y0; if (Math.abs(dy) > 6) moved = true;
      el.style.setProperty('--dy', (dy < 0 ? dy : dy / 4) + 'px');
    });
    const up = () => {
      if (y0 == null) return;
      const quick = performance.now() - t0 < 260; y0 = null;
      el.classList.remove('pn-drag');
      if (dy < -30 || (moved && vy < -0.45)) { throwAway(); return; }
      el.classList.remove('pn-held'); el.style.removeProperty('--dy');
      if (!moved && quick) { pinned = !pinned; el.classList.toggle('pn-pin', pinned); }
      if (!pinned) resume(1800);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    return el;
  }
  function pause() { clearTimeout(hideT); left = until ? Math.max(0, until - Date.now()) : -1; }
  function resume(min) { clearTimeout(hideT); if (left < 0) return; const ms = Math.max(left, min || 0); until = Date.now() + ms; hideT = setTimeout(hide, ms); }
  function throwAway() {
    clearTimeout(hideT); pinned = false;
    el.classList.remove('pn-held', 'pn-pin'); el.classList.add('pn-out'); el.style.removeProperty('--dy');
    sh.classList.remove('pn-on'); setTimeout(() => { el.classList.remove('pn-on', 'pn-out'); }, 330); cur = '';
  }
  function hide() { if (!el) return; clearTimeout(hideT); pinned = false; el.classList.remove('pn-on', 'pn-held', 'pn-pin', 'pn-drag'); sh.classList.remove('pn-on'); el.style.removeProperty('--dy'); cur = ''; }

  function plNote(text, o) {
    o = o || {};
    const p = mk(), kind = o.kind == null ? 'info' : o.kind;
    const key = kind + '|' + text + '|' + (o.sub || '');
    p.className = (p.classList.contains('pn-on') ? 'pn-on ' : '') + 'k-' + kind + (pinned ? ' pn-pin' : '');
    p.innerHTML = '<div class="pb">' + (kind === 'plain' ? '' : '<i class="d"></i>') + '<span class="t"></span></div>';
    const t = p.querySelector('.t'); t.textContent = text;
    if (o.sub) { const s = document.createElement('small'); s.textContent = ' · ' + o.sub; t.appendChild(s); }
    if (!p.classList.contains('pn-on')) requestAnimationFrame(() => requestAnimationFrame(() => { p.classList.add('pn-on'); sh.classList.add('pn-on'); }));
    cur = key;
    if (pinned && !riding()) return;
    clearTimeout(shT); shT = setTimeout(() => sh.classList.remove('pn-on'), 3000); /* the dark band is always brief */
    /* Ali 10:37Z Dec 17: only sync pills go by themselves; every other pill stays until you throw it away (3 s during a ride) */
    /* Ali 11:55Z Dec 17: pills must not get stuck. Sync pills are short; every other pill stays longer (5 s, a bit more
       for longer text) and then goes by itself. Hold keeps it, tap pins it, throw up dismisses. 3 s during a ride. */
    const ms = riding() ? 3000 : o.sync ? (o.ms || 2800) : Math.min(8000, 5000 + Math.max(0, text.length - 30) * 60);
    clearTimeout(hideT); until = ms ? Date.now() + ms : 0; if (ms) hideT = setTimeout(hide, ms);
  }
  plNote.hide = hide;
  plNote.style = s => { H.dataset.pn = s; try { localStorage.setItem('pl:pn', s); } catch (_) {} };
  window.plNote = plNote;
})();

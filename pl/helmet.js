/* Pitlean helmet password toggle (reusable).
   Visor closed = password hidden, visor open = password visible. Only the visor
   rotates; the shell never moves. Colour comes from --pl-icon (the app's icon
   colour) or the surrounding text colour.

   Every <input type="password"> on the page gets one automatically, including
   ones added later. Opt out with data-no-helmet on the input.
   Manual use: PLHelmet.attach(inputEl)  |  raw markup: PLHelmet.svg() */
(function () {
  'use strict';
  if (window.PLHelmet) return;
  let n = 0;

  const CSS = `
:root{--pl-icon:#c8c8cd}
.plh{position:relative;display:block}
.plh.plh-inl{display:inline-block;vertical-align:middle}
.plh>input::-ms-reveal,.plh>input::-ms-clear{display:none}
.plh-btn{position:absolute;top:50%;right:2px;transform:translateY(-50%);width:48px;height:48px;display:inline-grid;place-items:center;
  border:0;padding:0;margin:0;background:transparent;color:var(--pl-icon,currentColor);cursor:pointer;border-radius:9px;
  -webkit-tap-highlight-color:transparent;touch-action:manipulation;-webkit-appearance:none;appearance:none;box-shadow:none;min-width:0;min-height:0}
.plh-btn:focus{outline:none}
.plh-btn:focus-visible{outline:2px solid currentColor;outline-offset:-4px}
.plh-btn svg{display:block;width:26px;height:26px;overflow:visible;pointer-events:none}
/* Both the visor and its knockout rotate around the exact same hinge. */
.plh-btn .visor-motion{transform-box:view-box;transform-origin:40px 29px;transform:rotate(0deg);transition:transform 280ms cubic-bezier(.25,.8,.25,1)}
.plh-btn[aria-pressed="true"] .visor-motion{transform:rotate(38deg)}
@media (prefers-reduced-motion:reduce){.plh-btn .visor-motion{transition:none}}`;

  const VISOR = 'M11 24 L39 24 C44 24 47 27 46 31 C45 34 42 36 38 37 C25 42 12 45 5 45 C6 37 8 29 11 24 Z';
  const SHELL = 'M12 23 C19 8 32 4 44 8 C55 12 61 24 59 35 C58 40 55 44 54 48 C53 52 50 54 46 54 L17 60 C12 61 8 55 5 46 C4 43 6 42 9 41 L15 39 C17 35 18 30 17 25 L12 25 Z';

  /* Helmet SVG with mask ids unique to this instance. */
  function svg() {
    const id = 'plh' + (++n), s = id + '-shell', v = id + '-visor';
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs>` +
      `<mask id="${s}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80" style="mask-type:luminance">` +
        `<rect x="-8" y="-8" width="80" height="80" fill="white"/>` +
        `<g class="visor-motion"><path d="${VISOR}" fill="black" stroke="black" stroke-width="4" stroke-linejoin="round"/></g>` +
        `<path d="M11 49 L23 45 L19 51 L13 54 Z" fill="black"/></mask>` +
      `<mask id="${v}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64" style="mask-type:luminance">` +
        `<rect width="64" height="64" fill="white"/><circle cx="40" cy="29" r="2.5" fill="black"/></mask></defs>` +
      `<path fill="currentColor" mask="url(#${s})" d="${SHELL}"/>` +
      `<g class="visor-motion"><path fill="currentColor" mask="url(#${v})" d="${VISOR}"/></g></svg>`;
  }

  function css() {
    if (document.getElementById('plh-css')) return;
    const st = document.createElement('style'); st.id = 'plh-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function attach(input) {
    if (!input || input._plh || input.hasAttribute('data-no-helmet') || !input.parentNode) return null;
    input._plh = 1; css();
    const full = !input.offsetWidth || !input.parentElement || input.offsetWidth >= input.parentElement.clientWidth - 1;
    const wrap = document.createElement('span');
    wrap.className = 'plh' + (full ? '' : ' plh-inl');
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    /* room for the helmet inside the field; the field's own size is unchanged */
    const pr = parseFloat(getComputedStyle(input).paddingRight) || 0;
    if (pr < 50) input.style.paddingRight = '50px';

    const b = document.createElement('button');
    b.type = 'button'; b.className = 'plh-btn';
    if (!input.id) input.id = 'plh-in' + (++n);
    b.setAttribute('aria-controls', input.id);
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Show password');
    b.innerHTML = svg();
    wrap.appendChild(b);

    /* follow the field's tab order (e.g. a field that is still hidden) */
    const syncTab = () => { b.tabIndex = input.tabIndex < 0 ? -1 : 0; };
    syncTab(); new MutationObserver(syncTab).observe(input, { attributes: true, attributeFilter: ['tabindex'] });

    /* keep focus (and the keyboard) in the field when tapping the helmet.
       On iPhone a tap on a button takes focus away and closes the keyboard, so the
       touch is handled here and its default (focus change + click) is cancelled. */
    let had = false, tEnd = 0;
    const toggle = () => {
      const show = input.type === 'password';
      let a = null, z = null; try { a = input.selectionStart; z = input.selectionEnd; } catch (_) {}
      input.type = show ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(show));
      b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      if (had && document.activeElement !== input) try { input.focus({ preventScroll: true }); } catch (_) {}
      if (a !== null && z !== null) try { input.setSelectionRange(a, z); } catch (_) {}
    };
    b.addEventListener('touchstart', () => { had = document.activeElement === input; }, { passive: true });
    b.addEventListener('touchend', e => { e.preventDefault(); tEnd = Date.now(); toggle(); }, { passive: false });
    b.addEventListener('mousedown', e => { had = document.activeElement === input; e.preventDefault(); });
    b.addEventListener('click', () => { if (Date.now() - tEnd > 700) toggle(); });
    return b;
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('input[type="password"]')) attach(root);
    root.querySelectorAll('input[type="password"]').forEach(attach);
  }

  function start() {
    scan(document.body);
    new MutationObserver(ms => { for (const m of ms) for (const nd of m.addedNodes) if (nd.nodeType === 1) scan(nd); })
      .observe(document.body, { childList: true, subtree: true });
  }

  window.PLHelmet = { svg, attach, scan };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

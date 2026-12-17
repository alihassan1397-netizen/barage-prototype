/* Pitlean message status icons (Ali Dec 17): sending -> sent -> delivered -> seen, bike themed.
   PLTK.svg(state) gives the icon for 'sending' | 'sent' | 'dlv' | 'seen' in the chosen style.
   Seen is blue, like a bike's high beam light. Five styles; PLTK.style picks one ('beam' = Ali's pick, with a clock while sending). */
(function () {
  'use strict';
  const BLUE = '#62d2ff';
  const W = (vb, body, cls) => `<svg class="pltk${cls ? ' ' + cls : ''}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;

  /* 1. Wheels: one wheel = sent, two wheels (a bike) = delivered, blue wheels = seen */
  const wheel = (cx, spin) => `<g${spin ? ' class="tkspin" style="transform-origin:' + cx + 'px 6px"' : ''}><circle cx="${cx}" cy="6" r="4.3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="${cx}" cy="6" r="1.1" fill="currentColor"/>` +
    [0, 60, 120].map(a => { const r = a * Math.PI / 180, dx = Math.cos(r) * 3.4, dy = Math.sin(r) * 3.4; return `<line x1="${(cx - dx).toFixed(2)}" y1="${(6 - dy).toFixed(2)}" x2="${(cx + dx).toFixed(2)}" y2="${(6 + dy).toFixed(2)}" stroke="currentColor" stroke-width=".7"/>`; }).join('') + '</g>';
  const wheels = {
    sending: () => W('0 0 12 12', wheel(6, 1)),
    sent: () => W('0 0 12 12', wheel(6)),
    dlv: () => W('0 0 20 12', wheel(5) + wheel(15)),
    seen: () => W('0 0 20 12', wheel(5) + wheel(15), 'tkseen')
  };

  /* 2. Chequered flags: one flag = sent, two = delivered, blue = seen; a waving flag while sending */
  const flag = (x, wave) => {
    let sq = ''; for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) if ((r + c) % 2 === 0) sq += `<rect x="${x + 1.2 + c * 2}" y="${1 + r * 2.2}" width="2" height="2.2" fill="currentColor"/>`;
    return `<g${wave ? ' class="tkwave" style="transform-origin:' + x + 'px 11px"' : ''}><line x1="${x + .6}" y1=".6" x2="${x + .6}" y2="11.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><rect x="${x + 1.2}" y="1" width="6" height="4.4" fill="none" stroke="currentColor" stroke-width=".6"/>${sq}</g>`;
  };
  const flags = {
    sending: () => W('0 0 9 12', flag(0, 1), 'tkdim'),
    sent: () => W('0 0 9 12', flag(0)),
    dlv: () => W('0 0 15 12', flag(0) + flag(6)),
    seen: () => W('0 0 15 12', flag(0) + flag(6), 'tkseen')
  };

  /* 3. Gear display: N = sending, 1 = sent, 2 = delivered, blue 2 = seen */
  const gearBox = (t, cls) => W('0 0 11 13', `<rect x=".7" y=".7" width="9.6" height="11.6" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.2"/><text x="5.5" y="9.9" text-anchor="middle" font-size="9" font-weight="800" font-family="ui-rounded,-apple-system,system-ui,sans-serif" fill="currentColor">${t}</text>`, cls);
  const gear = { sending: () => gearBox('N', 'tkblink'), sent: () => gearBox('1'), dlv: () => gearBox('2'), seen: () => gearBox('2', 'tkseen') };

  /* 4. Speed ticks: slanted ticks with motion lines; a rev needle sweeps while sending */
  const tick = (x) => `<path d="M${x} 6.6l2.8 2.9 6.4-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  const streaks = `<path d="M.6 5h2.4M.2 7.6h2" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity=".7"/>`;
  const speed = {
    sending: () => W('0 0 14 12', `<path d="M2.2 10.2a5.4 5.4 0 1 1 9.6 0" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><g class="tkrev" style="transform-origin:7px 8px"><line x1="7" y1="8" x2="7" y2="4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></g><circle cx="7" cy="8" r="1.2" fill="currentColor"/>`),
    sent: () => W('0 0 14 12', `<g transform="skewX(-14) translate(2.4 0)">${streaks}${tick(3.2)}</g>`),
    dlv: () => W('0 0 19 12', `<g transform="skewX(-14) translate(2.4 0)">${streaks}${tick(3.2)}${tick(7.8)}</g>`),
    seen: () => W('0 0 19 12', `<g transform="skewX(-14) translate(2.4 0)">${streaks}${tick(3.2)}${tick(7.8)}</g>`, 'tkseen')
  };

  /* 5. Headlight: lamp blinks while sending, low beam = sent, high beam = delivered, BLUE high beam = seen (like the dash light) */
  const lamp = `<path d="M9 2.2c3.6 0 5.2 1.7 5.2 3.8S12.6 9.8 9 9.8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`;
  const low = `<path d="M6.8 3.4L2.4 4.8M6.8 6L2.4 7.4M6.8 8.6L2.4 10" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>`;
  const high = `<path d="M6.8 3.2H2M6.8 6H2M6.8 8.8H2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>`;
  /* Ali 15:46Z Dec 17: clock = not sent yet, lamp off = sent, low beam = delivered, blue high beam = seen */
  const clock = W('0 0 12 12', '<circle cx="6" cy="6" r="4.9" fill="none" stroke="currentColor" stroke-width="1.3"/><g class="tkclk" style="transform-origin:6px 6px"><path d="M6 6V2.9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></g><path d="M6 6h2.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>');
  const beam = {
    sending: () => clock,
    sent: () => W('0 0 15 12', lamp, 'tkoff'),
    dlv: () => W('0 0 15 12', lamp + low),
    seen: () => W('0 0 15 12', `<path d="M9 2.2c3.6 0 5.2 1.7 5.2 3.8S12.6 9.8 9 9.8z" fill="currentColor"/>` + high, 'tkseen tkglow')
  };

  const SETS = { wheels, flags, gear, speed, beam };
  const NAMES = { wheels: 'Wheels', flags: 'Chequered flags', gear: 'Gear display', speed: 'Speed ticks', beam: 'Headlight' };

  const css = `
  .sheet.chatfull .cmsg.me .cbub em{opacity:1!important}
  .cmsg.me .cbub em .pltk{color:rgba(255,255,255,.8)}
  .cmsg.me .cbub em .pltk.tkseen{color:${BLUE}}
  .pltk{height:13px;width:auto;vertical-align:-2px;margin-left:5px;overflow:visible;color:currentColor;flex:none}
  .pltk.tkseen{color:${BLUE}}
  .pltk.tkglow{filter:drop-shadow(0 0 2px ${BLUE}aa)}
  .pltk.tkdim{opacity:.85}
  .cmsg.me .cbub em .pltk.tkoff{color:rgba(255,255,255,.55)}
  .pltk .tkclk{animation:tkSpin 3s linear infinite}
  .pltk .tkspin{animation:tkSpin 1s linear infinite}
  .pltk .tkrev{animation:tkRev 1.1s ease-in-out infinite alternate}
  .pltk .tkwave{animation:tkWave .9s ease-in-out infinite alternate}
  .pltk.tkblink{animation:tkBlink 1s ease-in-out infinite}
  @keyframes tkSpin{to{transform:rotate(360deg)}}
  @keyframes tkRev{from{transform:rotate(-70deg)}to{transform:rotate(70deg)}}
  @keyframes tkWave{from{transform:skewY(-6deg)}to{transform:skewY(6deg)}}
  @keyframes tkBlink{50%{opacity:.3}}
  @media (prefers-reduced-motion:reduce){.pltk *,.pltk{animation:none!important}}`;
  if (!document.getElementById('pltkCss')) { const s = document.createElement('style'); s.id = 'pltkCss'; s.textContent = css; (document.head || document.documentElement).append(s); }

  window.PLTK = {
    style: 'beam', SETS, NAMES, BLUE,
    svg(state, style) { const set = SETS[style || PLTK.style] || SETS.wheels; return (set[state] || set.sent)(); },
    /* status of a chat message object from pl/chat.js */
    state(m) { return m.f ? 'fail' : (m.p || !m.id) ? 'sending' : m.r ? 'seen' : m.dl ? 'dlv' : 'sent'; }
  };
})();

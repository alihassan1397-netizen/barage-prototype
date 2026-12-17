/* Pitlean website: top bar, signed-in state, hero map (or video), blurred map teaser, scroll reveals.
   Computers and (since Ali 08:48Z Dec 17) phone browsers; only the iPhone app goes straight to the app.
   On phones and tablets every live-map button is "Launch web app" and opens the app at /?app=1. */
(function () {
  'use strict';
  const ua = navigator.userAgent || '';
  const MOB = /iPhone|iPod|iPad|Android|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const APP = '/?app=1';
  document.documentElement.classList.toggle('mob', MOB);

  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const signedIn = (() => {
    try {
      if (!localStorage.getItem('pl:uid')) return false;
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k) || k === 'pl:pv:sess') return true; }
    } catch (_) {}
    return false;
  })();
  document.documentElement.classList.toggle('in', signedIn);

  /* "Open the live map" (Ali 08:32Z; 20:56Z Dec 17 no more Login / Sign up drop-down): the button flies to the middle
     and becomes the globe (globe.js). Signed in it asks for your location first and zooms into the live map;
     signed out the globe blurs as soon as it has formed and the sign-in comes up on top of it.
     Phones (labelled "Launch web app") play the same thing and land in the web app. */
  const acct = $('.acct');
  if (acct) acct.innerHTML = '<div class="olm sm" data-olm></div>';
  $$('[data-in]').forEach(a => { if (MOB) { a.textContent = 'Launch web app'; a.href = APP; } else if (signedIn) { a.textContent = a.dataset.in; a.href = '/map/#live'; } });
  const OLM_I = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';
  const playMap = (b, e) => {
    if (window.PLGlobe) { e && e.preventDefault(); signedIn ? PLGlobe.live(b) : PLGlobe.join(b); return; }
    if (e && b.tagName === 'A') return; /* another page: follow the link */
    location.href = signedIn ? '/?go=live' : '/?go=join';
  };
  $$('[data-olm]').forEach(w => {
    const sm = w.classList.contains('sm') ? ' sm' : '';
    w.innerHTML = `<button class="btn w${sm} olmb" type="button">${OLM_I}<span>${MOB ? 'Launch web app' : 'Open the live map'}</span></button>`;
    const b = w.querySelector('.olmb');
    b.addEventListener('click', e => { e.stopPropagation(); playMap(b); });
  });
  /* the map card's button (Ali 10:32Z): plays the same build-up as the top-right one, and while it's
     on screen the top-right button hides */
  $$('[data-live]').forEach(a => {
    a.addEventListener('click', e => { if (window.PLGlobe) playMap(a, e); });
    new IntersectionObserver(es => { document.body.classList.toggle('olmhide', es[0].isIntersecting); }, { threshold: .6 }).observe(a);
  });

  /* solid top bar once you scroll */
  const nav = $('.nav');
  const onScroll = () => nav && nav.classList.toggle('solid', scrollY > 20 || !$('.hero'));
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* hero: rotating 3D map now; set data-video="/media/hero.mp4" on .hero-media to play a video instead */
  const hm = $('.hero-media');
  let heroOn = false;
  function startHero() {
    if (!hm || heroOn) return; heroOn = true;
    if (hm.dataset.video) {
      const v = document.createElement('video'); v.src = hm.dataset.video; v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
      v.addEventListener('playing', () => v.classList.add('on')); hm.append(v); v.play().catch(() => {});
    } else if (window.PLHero) {
      const el = document.createElement('div'); el.className = 'hm'; hm.append(el);
      const run = PLHero.mount(el, { tour: true, live: true });
      /* hide the map when the hero is off screen */
      new IntersectionObserver(es => { el.style.visibility = es[0].isIntersecting ? '' : 'hidden'; }).observe(hm);
      addEventListener('pagehide', () => run.stop());
    }
  }
  window.PLSite = { signedIn, startHero };
  /* map teaser: blurred until you sign in */
  const mc = $('.mapcard');
  if (mc && window.PLHero) {
    const el = document.createElement('div'); el.className = 'hm'; mc.prepend(el);
    let started = false;
    new IntersectionObserver(es => { if (es[0].isIntersecting && !started) { started = true; PLHero.mount(el, { tour: false, live: true }); } }, { rootMargin: '200px' }).observe(mc);
  }

  /* reveal on scroll */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('.rv').forEach(e => io.observe(e));
  const y = $('#yr'); if (y) y.textContent = new Date().getFullYear();
})();

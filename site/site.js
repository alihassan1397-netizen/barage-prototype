/* Pitlean website (computers): top bar, signed-in state, hero map (or video), blurred map teaser, scroll reveals.
   Phones never get here: the server sends phones (and the iPhone app) the app itself at pitlean.com. */
(function () {
  'use strict';
  const ua = navigator.userAgent || '';
  /* an iPad in desktop mode says "Macintosh": send it to the app too */
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) { location.replace('/map/' + location.hash); return; }

  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const signedIn = (() => {
    try {
      if (!localStorage.getItem('pl:uid')) return false;
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k) || k === 'pl:pv:sess') return true; }
    } catch (_) {}
    return false;
  })();
  document.documentElement.classList.toggle('in', signedIn);

  /* account buttons in the top bar */
  const acct = $('.acct');
  if (acct) acct.innerHTML = signedIn
    ? `<a class="btn w sm" href="/map/#live">Open the live map</a>`
    : `<a class="btn g sm" href="/map/?signin=1">Sign in</a><a class="btn w sm" href="/map/?join=1">Join Pitlean</a>`;
  $$('[data-in]').forEach(a => { if (signedIn) { a.textContent = a.dataset.in; a.href = '/map/#live'; } });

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

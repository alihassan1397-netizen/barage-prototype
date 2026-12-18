/* Pitlean iPhone app only: Start ride / End ride pressed on the CarPlay car screen (ios/Pitlean/CarPlay, Ali Dec 18).
   The app calls __PLN.car(cmd):
   - 'start'        phone open on Pitlean: start a real ride, same as the red GO
   - 'resume'       the ride was started from the car while this page was asleep; the app recorded it, pick it up
   - 'stop'         end and save the ride that is on
   - 'resume-stop'  the ride was ended from the car while this page was asleep: take the kept points and save it
   A ride ended from the car is also saved at the next launch if the app was closed before this page could run
   (__PLN.ride.stop). Nothing runs in a browser. */
(function () {
  'use strict';
  const N = window.__PLN; if (!N || !N.native) return;
  const X = () => window.PLX || {};
  const R = () => { try { return X().R; } catch (_) { return null; } };
  const post = m => { try { webkit.messageHandlers.pl.postMessage(m); } catch (_) {} };
  const toast = t => { try { (X().toast || window.toast)(t); } catch (_) {} };
  /* waits until the page's ride is on (rideRestore picks the kept ride up asynchronously), then runs f */
  const whenOn = (f, ms) => { const t0 = Date.now(); const k = () => { const r = R(); if (r && r.on && r.pts) return f(r); if (Date.now() - t0 < (ms || 8000)) setTimeout(k, 250); }; k(); };
  /* save: first take the GPS points the app kept while the page slept, so the saved ride is complete */
  const finish = () => { post({ t: 'flush' }); setTimeout(() => { const r = R(); if (r && r.on && X().recFinish) { X().recFinish(); toast('Ride ended from CarPlay and saved'); } }, 600); };
  const restore = () => { const P = X(); if (N.ride && N.ride.n > 0 && P.rideRestore) P.rideRestore(); else if (P.recOpen && P.recStart) { P.recOpen(); P.recStart(false); } };

  N.onCar = cmd => {
    const P = X(), r = R();
    if (cmd === 'start') { if (!r || !r.on) { P.recOpen && P.recOpen(); P.recStart && P.recStart(false); toast('Ride started from CarPlay'); } return; }
    if (cmd === 'resume') { if (!r || !r.on) { restore(); whenOn(() => toast('Ride started from CarPlay')); } return; }
    if (cmd === 'stop') { if (r && r.on) finish(); return; }
    if (cmd === 'resume-stop') { if (r && r.on) finish(); else { restore(); whenOn(finish); } }
  };
  const start = () => {
    while (N._car && N._car.length) N.onCar(N._car.shift());
    /* ended on the car screen, then the app was closed before this page ran: the launch picks the ride up (rideRestore
       at boot); save it instead of carrying it on */
    if (N.ride && N.ride.stop) whenOn(finish, 10000);
  };
  if (window.PL && PL.ready && PL.ready.then) PL.ready.then(() => setTimeout(start, 900), start); else setTimeout(start, 1600);
})();

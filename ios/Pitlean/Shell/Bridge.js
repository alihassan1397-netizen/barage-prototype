/* Pitlean iPhone app bridge (injected before the page's own scripts).
   navigator.geolocation and navigator.wakeLock are served by the native app:
   - GPS fixes come from iOS (and keep coming while the screen is off; they are delivered with their real timestamps
     when the app is back in front, so the ride track has no hole)
   - a screen wake lock = ride mode: screen stays on, GPS keeps running in the background. */
(function () {
  if (window.__PLN) return;
  const post = m => { try { webkit.messageHandlers.pl.postMessage(m); } catch (_) {} };
  const W = new Map(); let nid = 1, last = null; const once = [];
  const mk = f => ({ coords: { latitude: f.lat, longitude: f.lng, accuracy: f.acc, altitude: f.alt, altitudeAccuracy: f.altAcc,
    heading: f.hdg, speed: f.spd }, timestamp: f.ts });
  const errObj = (code, message) => ({ code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
  window.__PLN = {
    native: true,
    /* a ride the app kept recording while the page was closed: {on, t0, n}. post {t:'rideGet'} -> rideData(points);
       post {t:'rideDone'} once it is saved */
    ride: window.__PLN_RIDE || null, _rd: null,
    rideData(list) { if (this.onRideData) this.onRideData(list); else this._rd = list; },
    fix(list) {
      for (const f of list) {
        last = f; const p = mk(f);
        for (const w of [...W.values()]) { try { w.ok(p); } catch (e) { console.error(e); } }
        while (once.length) { const o = once.shift(); try { o.ok(p); } catch (e) {} }
      }
    },
    /* taps on the ride Live Activity (Dynamic Island / Lock Screen): 'ride' or 'end' (pl/activity.js) */
    _act: [],
    open(what) { if (this.onOpen) this.onOpen(what); else this._act.push(what); },
    /* CarPlay buttons (Start ride / End ride on the car screen): 'start' | 'resume' | 'stop' | 'resume-stop' (pl/carplay.js) */
    _car: [],
    car(cmd) { if (this.onCar) this.onCar(cmd); else this._car.push(cmd); },
    /* push notifications: the native app hands over its device token and taps on notifications (pl/push.js) */
    _tok: null, _open: [],
    pushToken(t) { this._tok = t; if (this.onPushToken) this.onPushToken(t); },
    pushOpen(d) { if (this.onPushOpen) this.onPushOpen(d); else this._open.push(d); },
    err(code, msg) {
      const e = errObj(code, msg || '');
      for (const w of [...W.values()]) { try { w.err && w.err(e); } catch (_) {} }
      while (once.length) { const o = once.shift(); try { o.err && o.err(e); } catch (_) {} }
    }
  };
  const geo = {
    watchPosition(ok, err, o) {
      const id = nid++; W.set(id, { ok, err }); post({ t: 'geo', on: W.size });
      if (last && Date.now() - last.ts < 10000) { const p = mk(last); setTimeout(() => { if (W.has(id)) ok(p); }, 0); }
      return id;
    },
    clearWatch(id) { if (W.delete(id)) post({ t: 'geo', on: W.size }); },
    getCurrentPosition(ok, err, o) {
      const age = Math.max((o && o.maximumAge) || 0, 5000);
      if (last && Date.now() - last.ts <= age) { const p = mk(last); setTimeout(() => ok(p), 0); return; }
      const e = { ok, err }; once.push(e); post({ t: 'geo1' });
      const to = o && o.timeout;
      if (to && isFinite(to)) setTimeout(() => { const i = once.indexOf(e); if (i >= 0) { once.splice(i, 1); err && err(errObj(3, 'Timeout')); } }, to);
    }
  };
  try { Object.defineProperty(navigator, 'geolocation', { get() { return geo; }, configurable: true }); } catch (_) {}
  let locks = 0;
  const wake = {
    request() {
      locks++; post({ t: 'wake', n: locks });
      const s = { released: false, type: 'screen', onrelease: null, addEventListener() {}, removeEventListener() {},
        release() { if (!s.released) { s.released = true; locks = Math.max(0, locks - 1); post({ t: 'wake', n: locks }); } return Promise.resolve(); } };
      return Promise.resolve(s);
    }
  };
  try { Object.defineProperty(navigator, 'wakeLock', { get() { return wake; }, configurable: true }); } catch (_) {}
  /* back in front: ask the app for the GPS fixes it kept while the page was asleep */
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') post({ t: 'flush' }); });
  document.documentElement.classList.add('pl-native');
})();

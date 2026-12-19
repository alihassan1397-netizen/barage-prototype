/* Pitlean offline support (Ali 16:02Z Dec 16: "it doesn't open if there's no WiFi").
   - The app page: network first (3 s), the copy saved on the phone when there is no connection.
   - The app's own files (scripts, styles, fonts, pictures, offline map data): served from the phone at once,
     refreshed in the background, so launches are fast and work offline.
   - OpenFreeMap map tiles: kept on the phone (up to MAX_TILES) so places you've seen still draw offline.
   - Supabase (accounts, chats, live map, sync) is never cached: it always goes to the network. */
const V = 'pl-2';
const APP = V + '-app', TILES = 'pl-tiles', OSMW = 'pl-osmw';
const MAX_TILES = 4000;
const SHELL = './';

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(APP);
    let html = '';
    try {
      const r = await fetch(SHELL + '?app=1', { cache: 'no-store' });
      if (r.ok) { html = await r.clone().text(); await c.put(SHELL, r); }
    } catch (_) {}
    /* everything the page itself names (scripts, styles, icons, fonts) */
    const urls = new Set();
    html.replace(/(?:src|href)="([^"#:]+)"/g, (_, u) => { if (!/^(\/\/|data:|mailto:|tel:)/.test(u)) urls.add(u); return _; });
    ['manifest.json', 'ml/maplibre-gl.js', 'ml/maplibre-gl.css', 'data/world.json', 'data/map-uae.json', 'data/map-major.json'].forEach(u => urls.add(u));
    await Promise.all([...urls].map(async u => {
      try { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await c.put(u, r); } catch (_) {}
    }));
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== APP && k !== TILES && k !== OSMW && k !== 'pl-launch') await caches.delete(k);
    await self.clients.claim();
  })());
});

const isNav = req => req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (/\/sw\.js$/.test(url.pathname) || /\.apk$/.test(url.pathname)) return;
    /* launch clips: the page keeps them in their own cache (pl-launch, pl/launch.js) */
    if (url.pathname.includes('/pl/launch/v/')) return;
    if (isNav(req)) { if (url.pathname === '/' || url.pathname === '/index.html') e.respondWith(page(req)); return; }
    if (url.pathname.startsWith('/osm/w/') || url.pathname.startsWith('/map/osm/w/')) { e.respondWith(osmw(req)); return; }
    e.respondWith(asset(req, url));
  } else if (url.hostname === 'tiles.openfreemap.org') {
    e.respondWith(tile(req, url));
  }
  /* anything else (Supabase, Instagram, music links...) goes straight to the network */
});

/* the app page: fresh when the network answers within 0.7 s, else the saved copy (refreshed in the background) */
async function page(req) {
  const c = await caches.open(APP);
  /* "/" is the website in a browser and the app with ?app=1 (or in the iPhone app): only the app page is kept for offline */
  const app = new URL(req.url).searchParams.has('app') || /PitleanApp/i.test(navigator.userAgent);
  const net = fetch(req).then(r => { if (app && r.ok && r.type === 'basic') c.put(SHELL, r.clone()); return r; });
  const saved = await c.match(SHELL);
  if (!saved) return net;
  if (!app) return net.catch(() => saved);   /* the website: always the network; the saved app only when offline */
  return Promise.race([
    net.catch(() => saved),
    new Promise(res => setTimeout(() => res(saved), 700))   /* Ali 09:07Z Dec 19 "very very slow": the app never waits long for the network; a newer page shows next launch */
  ]);
}

/* the app's own files: the phone's copy at once, refreshed in the background */
async function asset(req, url) {
  const c = await caches.open(APP);
  const hit = await c.match(req) || (url.search ? null : await c.match(req, { ignoreSearch: true }));
  const net = fetch(req).then(async r => {
    if (r.ok && r.type === 'basic' && r.status === 200) {
      await c.put(req, r.clone());
      /* a new ?v= of a file replaces the old one */
      if (url.search) for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); }
    }
    return r;
  });
  if (hit) { net.catch(() => {}); return hit; }
  return net.catch(async () => (await c.match(req, { ignoreSearch: true })) || Response.error());
}

/* map tiles: tile files never change for a given address, so the saved copy wins; the tile index changes daily */
let tileN = 0;
async function tile(req, url) {
  const c = await caches.open(TILES);
  const index = !/\.(pbf|png|jpg|webp)$/.test(url.pathname) && !/\/fonts\//.test(url.pathname) && !/\/sprites?\//.test(url.pathname);
  if (index) {
    try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
    catch (_) { return (await c.match(req)) || Response.error(); }
  }
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) { await c.put(req, r.clone()); if (++tileN % 200 === 0) trim(c); }
  return r;
}
/* worldwide map data (speed limits, cameras, petrol stations): the saved copy at once, refreshed in the background,
   and only the last MAX_OSMW files are kept (riders only need the places they go) */
const MAX_OSMW = 600;
let osmN = 0;
async function osmw(req) {
  const c = await caches.open(OSMW);
  const hit = await c.match(req);
  const net = fetch(req).then(async r => {
    if (r.ok && r.status === 200) { await c.put(req, r.clone()); if (++osmN % 50 === 0) { const k = await c.keys(); for (let i = 0; i < k.length - MAX_OSMW; i++) await c.delete(k[i]); } }
    return r;
  });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}
async function trim(c) {
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

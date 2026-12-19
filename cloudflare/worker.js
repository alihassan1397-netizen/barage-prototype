// pitlean.com: serves the Pitlean web app from Workers KV (binding SITE), cached at the edge.
// Files are uploaded by .github/workflows/pitlean-site.yml (cloudflare/deploy-site.mjs) on every push.
// KV keys: "cur" = live deploy id, "m:<id>" = manifest {path: [sha256, size, parts]},
// "x" = extra files kept across deploys (downloads), "h:<sha256>[:<part>]" = file bytes.
const TYPES = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", txt: "text/plain; charset=utf-8",
  webp: "image/webp", png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml", ico: "image/x-icon",
  woff2: "font/woff2", wasm: "application/wasm", webmanifest: "application/manifest+json",
  apk: "application/vnd.android.package-archive",
  mp4: "video/mp4",   /* launch clips (Ali Dec 19: without this every clip was a 404 and never played) */
};
/* only the iPhone app opens straight into the app at "/"; every browser (computer or phone) gets the website there
   (Ali 08:48Z Dec 17: phones get the website too, the app opens from "Launch web app" = /?app=1) */
const APP_UA = /PitleanApp/i;
const BLOCKED = /(^|\/)\.|\.(md|sql)$/i;
const enc = new TextEncoder();

function same(a, b) {
  const x = enc.encode(a || ""), y = enc.encode(b || "");
  if (x.length !== y.length || !x.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

// Deploys are signed by GitHub Actions itself (OIDC token), so no secret is stored anywhere.
const GH_ISS = "https://token.actions.githubusercontent.com", GH_REPO = "alihassan1397-netizen/barage-prototype", AUD = "pitlean.com";
let JWKS = null, JWKS_T = 0;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function githubOk(tok) {
  try {
    const [h, p, sig] = tok.split("."), head = JSON.parse(new TextDecoder().decode(b64u(h))), claims = JSON.parse(new TextDecoder().decode(b64u(p)));
    if (head.alg !== "RS256") return false;
    if (!JWKS || Date.now() - JWKS_T > 3600e3 || !JWKS.keys.some(k => k.kid === head.kid)) { JWKS = await (await fetch(GH_ISS + "/.well-known/jwks")).json(); JWKS_T = Date.now(); }
    const jwk = JWKS.keys.find(k => k.kid === head.kid); if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(sig), enc.encode(h + "." + p))) return false;
    const now = Date.now() / 1000;
    return claims.iss === GH_ISS && claims.aud === AUD && claims.repository === GH_REPO && (claims.ref === "refs/heads/main" || claims.ref === "refs/heads/claude/project-thread-zoal9j") && claims.exp > now && (claims.nbf || 0) <= now + 60;
  } catch (_) { return false; }
}

async function deploy(request, env, path) {
  const auth = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  const okKey = env.DEPLOY_KEY && same(request.headers.get("x-deploy-key"), env.DEPLOY_KEY);
  if (!okKey && !(auth && await githubOk(auth))) return json({ error: "forbidden" }, 403);
  const KV = env.SITE;
  if (path === "missing" && request.method === "POST") {
    // hashes the client has; returns the ones the live deploy (or extras) does not hold yet
    const want = await request.json();
    const cur = await KV.get("cur");
    const have = new Set();
    for (const m of [cur && await KV.get("m:" + cur, "json"), await KV.get("x", "json")]) if (m) for (const v of Object.values(m)) have.add(v[0]);
    return json(want.filter(h => !have.has(h)));
  }
  let m = path.match(/^blob\/([0-9a-f]{64})(?::(\d+))?$/);
  if (m && request.method === "PUT") {
    await KV.put("h:" + m[1] + (m[2] != null ? ":" + m[2] : ""), await request.arrayBuffer());
    return json({ ok: true });
  }
  if (path === "commit" && request.method === "POST") {
    const man = await request.json(), id = String(Date.now());
    await KV.put("m:" + id, JSON.stringify(man));
    await KV.put("cur", id);
    return json({ ok: true, id, files: Object.keys(man).length });
  }
  if (path === "extra" && request.method === "POST") {
    const add = await request.json(), x = (await KV.get("x", "json")) || {};
    Object.assign(x, add);
    await KV.put("x", JSON.stringify(x));
    return json({ ok: true, files: Object.keys(x).length });
  }
  // World OpenStreetMap data (speed limits, cameras, petrol stations; Ali 12:54Z Dec 17): far too many files for the
  // manifest, so each file is its own KV key "w:<path>" and each region keeps a hash index "wi:<region>" so a weekly
  // rebuild only writes what changed. Served at /osm/w/<path>.
  m = path.match(/^w\/o\/(osm\/w\/[A-Za-z0-9_\-\/.]+\.json)$/);
  if (m && request.method === "PUT") {
    if (m[1].includes("..")) return json({ error: "bad path" }, 400);
    await KV.put("w:" + m[1], await request.arrayBuffer());
    return json({ ok: true });
  }
  m = path.match(/^w\/idx\/([A-Za-z0-9_\-]+)$/);
  if (m && request.method === "GET") return json((await KV.get("wi:" + m[1], "json")) || {});
  if (m && request.method === "POST") { await KV.put("wi:" + m[1], await request.text()); return json({ ok: true }); }
  return json({ error: "unknown" }, 404);
}

function bodyOf(env, ent) {
  const [h, , parts] = ent;
  if (!parts || parts < 2) return env.SITE.get("h:" + h, { type: "stream", cacheTtl: 86400 });
  const { readable, writable } = new TransformStream();
  (async () => {
    for (let i = 0; i < parts; i++) {
      const s = await env.SITE.get("h:" + h + ":" + i, { type: "stream", cacheTtl: 86400 });
      if (!s) { await writable.abort("missing part"); return; }
      await s.pipeTo(writable, { preventClose: true });
    }
    await writable.close();
  })();
  return readable;
}

// Until the first upload lands in KV, keep serving the last pinned commit from GitHub (works only while the repo is public).
const OLD_REPO = "alihassan1397-netizen/barage-prototype", OLD_COMMIT = "52e8408c255680125c6ac9874e5f75f1519d7d38";
async function fromGitHub(request, ctx, url, path, ext) {
  const src = await fetch(`https://raw.githubusercontent.com/${OLD_REPO}/${OLD_COMMIT}/${path}`, { cf: { cacheTtl: 31536000, cacheEverything: true } });
  if (!src.ok) return new Response("Not found", { status: 404 });
  const h = new Headers({ "content-type": TYPES[ext], "x-content-type-options": "nosniff",
    "cache-control": ext === "html" ? "public, max-age=0, must-revalidate" : "public, max-age=300" });
  return new Response(request.method === "HEAD" ? null : src.body, { headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === "www.pitlean.com") {
      url.hostname = "pitlean.com";
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname.startsWith("/__deploy/")) return deploy(request, env, url.pathname.slice(10));
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    let path = decodeURIComponent(url.pathname), alt = null, vary = false;
    /* website vs app (Ali 07:57Z Dec 16, phones too since 08:48Z Dec 17): browsers get the website at "/", the iPhone app
       (UA "PitleanApp") gets the app. The app lives at /map/ (same files, the prefix is dropped) and at /?app=1. */
    if (path === "/" || path === "/index.html") {
      vary = true;
      if (path === "/" && !APP_UA.test(request.headers.get("user-agent") || "") && !url.searchParams.has("app")) { path = "/site/index.html"; alt = "index.html"; }
    } else if (path === "/about/") path = "/site/about.html";
    else if (path.startsWith("/map/")) path = path.slice(4);
    if (path.endsWith("/")) path += "index.html";
    path = path.replace(/^\/+/, "");
    if (path.includes("..") || BLOCKED.test(path)) return new Response("Not found", { status: 404 });
    const ext = (path.split(".").pop() || "").toLowerCase();
    if (!TYPES[ext]) {
      if (!path.includes(".")) return Response.redirect(url.origin + "/" + path + "/", 301);
      return new Response("Not found", { status: 404 });
    }
    if (path.startsWith("osm/w/") && ext === "json") {
      // stored gzipped by cloudflare/osm/upload_world.mjs; KV's own edge cache (cacheTtl) keeps repeat reads cheap
      const b = await env.SITE.get("w:" + path, { type: "arrayBuffer", cacheTtl: 3600 });
      if (!b) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain", "cache-control": "public, max-age=600", "access-control-allow-origin": "*" } });
      const h = { "content-type": TYPES.json, "content-encoding": "gzip", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*", "x-content-type-options": "nosniff", "vary": "accept-encoding" };
      return new Response(request.method === "HEAD" ? null : b, { headers: h, encodeBody: "manual" });
    }
    const cur = await env.SITE.get("cur", { cacheTtl: 60 });
    if (!cur) return fromGitHub(request, ctx, url, path, ext);

    const cache = caches.default;
    const key = new Request(url.origin + "/__v/" + cur + "/" + path);
    let res = ext === "apk" ? null : await cache.match(key);
    if (!res) {
      const man = await env.SITE.get("m:" + cur, { type: "json", cacheTtl: 86400 });
      let ent = man && man[path];
      if (!ent && alt && man && man[alt]) { path = alt; ent = man[alt]; }
      if (!ent) { const x = await env.SITE.get("x", { type: "json", cacheTtl: 60 }); ent = x && x[path]; }
      if (!ent) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
      const body = await bodyOf(env, ent);
      if (!body) return new Response("Temporarily unavailable", { status: 502 });
      const h = new Headers();
      h.set("content-type", TYPES[ext]);
      h.set("content-length", String(ent[1]));
      h.set("cache-control", ext === "html" ? "public, max-age=0, must-revalidate" : ext === "apk" ? "no-cache" : (/^(wasm|woff2|webp|png|jpg|ico|mp4)$/.test(ext) ? "public, max-age=86400" : "public, max-age=300"));
      h.set("x-content-type-options", "nosniff");
      h.set("referrer-policy", "strict-origin-when-cross-origin");
      h.set("etag", '"' + ent[0].slice(0, 16) + '"');
      if (ext === "apk") h.set("content-disposition", 'attachment; filename="' + path.split("/").pop() + '"');
      res = new Response(body, { status: 200, headers: h });
      if (ext !== "apk") ctx.waitUntil(cache.put(key, res.clone()));
    }
    if (vary) { res = new Response(res.body, res); res.headers.set("vary", "user-agent"); }
    if (request.headers.get("if-none-match") === res.headers.get("etag")) return new Response(null, { status: 304, headers: res.headers });
    return request.method === "HEAD" ? new Response(null, { headers: res.headers }) : res;
  },
};

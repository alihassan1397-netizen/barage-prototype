// pitlean.com — serves the Pitlean web app from a pinned commit of this repo,
// cached at Cloudflare's edge. To ship a new version, change COMMIT and redeploy.
const REPO = "alihassan1397-netizen/barage-prototype";
const COMMIT = "b30247f1b43dd5bb2d56282dc42e11436c879134";
const TYPES = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", txt: "text/plain; charset=utf-8",
  webp: "image/webp", png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml", ico: "image/x-icon",
  woff2: "font/woff2", wasm: "application/wasm", webmanifest: "application/manifest+json",
};
const BLOCKED = /(^|\/)\.|\.(md|sql)$/i;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === "www.pitlean.com") {
      url.hostname = "pitlean.com";
      return Response.redirect(url.toString(), 301);
    }
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith("/")) path += "index.html";
    path = path.replace(/^\/+/, "");
    if (path.includes("..") || BLOCKED.test(path)) return new Response("Not found", { status: 404 });
    const ext = (path.split(".").pop() || "").toLowerCase();
    if (!TYPES[ext]) {
      // no extension: treat as a directory
      if (!path.includes(".")) return Response.redirect(url.origin + "/" + path + "/", 301);
      return new Response("Not found", { status: 404 });
    }

    const cache = caches.default;
    const key = new Request(url.origin + "/__v/" + COMMIT + "/" + path);
    let res = await cache.match(key);
    if (!res) {
      const src = await fetch(`https://raw.githubusercontent.com/${REPO}/${COMMIT}/${path}`, { cf: { cacheTtl: 31536000, cacheEverything: true } });
      if (src.status === 404) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
      if (!src.ok) return new Response("Temporarily unavailable", { status: 502 });
      const h = new Headers();
      h.set("content-type", TYPES[ext]);
      h.set("cache-control", ext === "html" ? "public, max-age=0, must-revalidate" : "public, max-age=3600");
      h.set("x-content-type-options", "nosniff");
      h.set("referrer-policy", "strict-origin-when-cross-origin");
      h.set("etag", '"' + COMMIT.slice(0, 12) + '"');
      res = new Response(src.body, { status: 200, headers: h });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    if (request.headers.get("if-none-match") === res.headers.get("etag")) return new Response(null, { status: 304, headers: res.headers });
    return request.method === "HEAD" ? new Response(null, { headers: res.headers }) : res;
  },
};

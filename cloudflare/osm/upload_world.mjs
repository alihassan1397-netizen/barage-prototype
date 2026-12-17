// Uploads one folder of world OpenStreetMap files to pitlean.com/osm/w/... (Cloudflare KV, one key per file, gzipped).
// Usage: node cloudflare/osm/upload_world.mjs <local dir> <served prefix, e.g. osm/w/r/germany> <index name>
// Each index name keeps {path: sha256} in KV, so a weekly rebuild only uploads files that changed.
// Signs in like deploy-site.mjs (GitHub OIDC in Actions on main, or DEPLOY_KEY).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

const BASE = process.env.SITE_URL || "https://pitlean.com";
const KEY = process.env.DEPLOY_KEY;
let tok = null, tokT = 0;
async function authHeaders() {
  if (KEY) return { "x-deploy-key": KEY };
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) { console.error("No DEPLOY_KEY and no GitHub OIDC token"); process.exit(1); }
  if (!tok || Date.now() - tokT > 120e3) {
    const r = await fetch(u + "&audience=pitlean.com", { headers: { authorization: "Bearer " + t } });
    tok = (await r.json()).value; tokT = Date.now();
  }
  return { authorization: "Bearer " + tok };
}
async function call(method, path, body, type = "application/json") {
  for (let a = 1; ; a++) {
    try {
      const r = await fetch(BASE + "/__deploy/" + path, { method, body, headers: { ...(await authHeaders()), "content-type": type } });
      if (!r.ok) throw new Error(method + " " + path + " -> " + r.status + " " + (await r.text()).slice(0, 200));
      return r.json();
    } catch (e) { if (a >= 6) throw e; await new Promise(r => setTimeout(r, 2000 * a)); }
  }
}

const [dir, prefix, name] = process.argv.slice(2);
if (!dir || !prefix || !name || !/^osm\/w(\/|$)/.test(prefix)) { console.error("usage: upload_world.mjs <dir> <osm/w/...> <index>"); process.exit(1); }
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(dir).filter(p => p.endsWith(".json"));
const idx = await call("GET", "w/idx/" + name);
const next = {}, todo = [];
for (const p of files) {
  const rel = prefix.replace(/\/$/, "") + "/" + relative(dir, p).split("\\").join("/");
  const h = createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 24);
  next[rel] = h;
  if (idx[rel] !== h) todo.push([rel, p]);
}
console.log(`${name}: ${files.length} files, ${todo.length} changed`);
let n = 0, bytes = 0;
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let it; (it = todo.shift());) {
    const gz = gzipSync(readFileSync(it[1]), { level: 9 });
    bytes += gz.length;
    await call("PUT", "w/o/" + it[0], gz, "application/octet-stream");
    if (++n % 200 === 0) console.log("uploaded " + n);
  }
}));
// files that are gone keep their old copy (harmless: nothing points at them any more); the index forgets them
await call("POST", "w/idx/" + name, JSON.stringify(next));
console.log(`${name}: uploaded ${n} files, ${(bytes / 1e6).toFixed(1)} MB gzipped`);

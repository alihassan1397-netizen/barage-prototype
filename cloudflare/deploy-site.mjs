// Uploads the web app to pitlean.com (Cloudflare Worker "pitlean", KV-backed).
// Usage: DEPLOY_KEY=... node cloudflare/deploy-site.mjs            -> whole site from git ls-files
//        DEPLOY_KEY=... node cloudflare/deploy-site.mjs --extra dl/Pitlean-test.apk=path/to/file.apk
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const BASE = process.env.SITE_URL || "https://pitlean.com";
const KEY = process.env.DEPLOY_KEY;
if (!KEY) { console.error("DEPLOY_KEY missing"); process.exit(1); }
const PART = 20 * 1024 * 1024;
const SKIP = /^(\.|app\/|cloudflare\/|build-scripts\/)|(^|\/)\.|\.(md|sql)$/i;

async function call(method, path, body, type = "application/json") {
  for (let a = 1; ; a++) {
    try {
      const r = await fetch(BASE + "/__deploy/" + path, { method, body, headers: { "x-deploy-key": KEY, "content-type": type } });
      if (!r.ok) throw new Error(method + " " + path + " -> " + r.status + " " + (await r.text()).slice(0, 200));
      return r.json();
    } catch (e) { if (a >= 4) throw e; await new Promise(r => setTimeout(r, 1500 * a)); }
  }
}

const args = process.argv.slice(2);
const extra = args[0] === "--extra";
const files = extra
  ? args.slice(1).map(s => { const [as, p] = s.split("="); return { as, p }; })
  : execSync("git ls-files -z").toString().split("\0").filter(f => f && !SKIP.test(f)).map(f => ({ as: f, p: f }));

const man = {}, blobs = new Map();
for (const f of files) {
  const b = readFileSync(f.p), h = createHash("sha256").update(b).digest("hex");
  const parts = b.length > PART ? Math.ceil(b.length / PART) : 0;
  man[f.as] = [h, b.length, parts];
  blobs.set(h, { b, parts });
}
const missing = await call("POST", "missing", JSON.stringify([...blobs.keys()]));
console.log(files.length + " files, " + missing.length + " to upload");
let n = 0;
const queue = [...missing];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let h; (h = queue.shift());) {
    const { b, parts } = blobs.get(h);
    if (!parts) await call("PUT", "blob/" + h, b, "application/octet-stream");
    else for (let i = 0; i < parts; i++) await call("PUT", "blob/" + h + ":" + i, b.subarray(i * PART, (i + 1) * PART), "application/octet-stream");
    if (++n % 25 === 0) console.log("uploaded " + n);
  }
}));
console.log(await call("POST", extra ? "extra" : "commit", JSON.stringify(man)));

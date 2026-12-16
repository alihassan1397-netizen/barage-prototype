// Copies the Barage web app (repo root) into app/www for the Android build.
import { cpSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, 'www');
const skip = new Set(['app', 'cloudflare', '.git', '.github', 'README.md', 'node_modules']);
rmSync(out, { recursive: true, force: true });
for (const f of readdirSync(root)) if (!skip.has(f) && !f.startsWith('.')) cpSync(join(root, f), join(out, f), { recursive: true });
console.log('Copied web app to', out);

// Génère la liste de précache + version du service worker dans dist/sw.js
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
const dist = 'dist';
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f === 'models') continue; walk(p); } else files.push(relative(dist, p).split(sep).join('/'));
  }
})(dist);
const list = files.filter((f) => f !== 'sw.js' && !f.endsWith('.map')).sort();
const h = createHash('sha1');
for (const f of list) h.update(f).update(readFileSync(join(dist, f)));
const version = h.digest('hex').slice(0, 10);
const urls = ['./', ...list];
let sw = readFileSync(join(dist, 'sw.js'), 'utf8');
sw = sw.replace('__VERSION__', version).replace("'__PRECACHE__'", "''").replace('__FILES__', JSON.stringify(urls));
writeFileSync(join(dist, 'sw.js'), sw);
console.log(`postbuild: ${list.length} fichiers en précache, version ${version}`);

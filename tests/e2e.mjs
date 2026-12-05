// Test bout-en-bout dans Chromium : PWA, téléchargement du modèle, synthèse, studio (micro simulé), puis MODE HORS LIGNE.
import http from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { chromium } from 'playwright';

const PREFIX = '/vwa-kreyol/';          // même sous-chemin que GitHub Pages
const DIST = new URL('../dist', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const OUT = new URL('./out', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
await mkdir(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain', '.onnx': 'application/octet-stream' };

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(PREFIX)) { res.writeHead(404); return res.end(); }
  p = p.slice(PREFIX.length) || 'index.html';
  try {
    let f = join(DIST, p); if ((await stat(f)).isDirectory()) f = join(f, 'index.html');
    const buf = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'content-length': buf.length });
    res.end(buf);
  } catch { res.writeHead(404); res.end('nf'); }
}).listen(0);
const port = server.address().port;
const URL0 = `http://localhost:${port}${PREFIX}`;

let failed = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) failed++; };

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await browser.newContext({ permissions: ['microphone'], viewport: { width: 412, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => { console.log('pageerror:', e.message); failed++; });
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text()); });

await page.goto(URL0);
await page.waitForSelector('#txt');
ok((await page.title()).includes('Vwa Kreyòl'), 'page chargée : ' + await page.title());
ok((await page.textContent('.foot')).includes('Développé par Lepolo'), 'signature « Développé par Lepolo » (pied de page)');

// manifest
const man = await (await fetch(URL0 + 'manifest.webmanifest')).json();
ok(man.id === 'com.lepolo.vwakreyol' && man.display === 'standalone', 'manifest PWA : ' + man.id);

// service worker + précache
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith('vwa-app-')), null, { timeout: 60000 });
await page.waitForTimeout(4000);
const cached = await page.evaluate(async () => { const k = (await caches.keys()).find((x) => x.startsWith('vwa-app-')); return (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname); });
ok(cached.some((u) => u.endsWith('.wasm')) && cached.some((u) => u.endsWith('index.html') || u.endsWith('/')), `précache app+ONNX runtime : ${cached.length} fichiers`);

// téléchargement du modèle
await page.click('#dl');
await page.waitForSelector('#setup.hidden', { state: 'attached', timeout: 240000 });
ok(true, 'modèle de base téléchargé et mis en cache');

// synthèse
await page.fill('#txt', 'Bonjou tout moun. Mwen gen 3 pitit, e yo gen 12 an. Sa koute 500 goud!');
await page.click('#go');
await page.waitForSelector('#result:not(.hidden)', { timeout: 240000 });
const info = await page.textContent('#rinfo');
console.log('   résultat :', info);
const dur = await page.evaluate(() => 0);
ok(/fraz/.test(info), 'synthèse en ligne : ' + info);
await page.screenshot({ path: join(OUT, 'generator.png') });

// MODE HORS LIGNE
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('#txt', { timeout: 30000 });
ok(true, 'rechargement hors ligne : app disponible');
await page.fill('#txt', 'Ala bèl jou sa a!');
await page.click('#go');
await page.waitForSelector('#result:not(.hidden)', { timeout: 240000 });
ok(true, 'synthèse hors ligne OK : ' + await page.textContent('#rinfo'));
ok((await page.textContent('#net')).includes('hors ligne'), 'indicateur hors ligne');

// studio (micro simulé)
await page.click('[data-tab=studio]');
await page.waitForSelector('#sent');
ok((await page.textContent('#sent')).length > 10, 'studio : phrase affichée « ' + (await page.textContent('#sent')) + ' »');
await page.click('#rec'); await page.waitForTimeout(2500); await page.click('#rec');
await page.waitForSelector('#qa .msg, #qa small', { timeout: 15000 });
console.log('   contrôle qualité :', (await page.textContent('#qa')).slice(0, 160));
await page.click('#keep');
await page.waitForTimeout(500);
ok((await page.textContent('#pn')).trim() === '1', 'studio : 1 phrase enregistrée (progression)');
await page.screenshot({ path: join(OUT, 'studio.png') });

await browser.close(); server.close();
if (failed) { console.log(`\n${failed} échec(s)`); process.exit(1); }
console.log('\nE2E OK');

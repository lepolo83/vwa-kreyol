// Test bout-en-bout dans Chromium : PWA, langues, voix créole + 2 voix françaises, studio par langue,
// export/import des voix, MODE HORS LIGNE, puis MISE À JOUR de l'app (les voix et enregistrements doivent survivre).
import http from 'node:http';
import { readFile, stat, mkdir, cp, readFile as rf, writeFile, rm } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { chromium } from 'playwright';

const norm = (u) => u.pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DIST = norm(new URL('../dist', import.meta.url));
const DIST2 = norm(new URL('./dist-v2', import.meta.url));
const OUT = norm(new URL('./out', import.meta.url));
await mkdir(OUT, { recursive: true });
const FR_VOICES = (process.env.E2E_FR_VOICES || 'fr_FR-siwis-medium,fr_FR-tom-medium').split(',');
const PREFIX = '/vwa-kreyol/';          // même sous-chemin que GitHub Pages
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain', '.onnx': 'application/octet-stream', '.data': 'application/octet-stream' };

let root = DIST;
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(PREFIX)) { res.writeHead(404); return res.end(); }
  p = p.slice(PREFIX.length) || 'index.html';
  try {
    let f = join(root, p); if ((await stat(f)).isDirectory()) f = join(f, 'index.html');
    const buf = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'content-length': buf.length, 'cache-control': 'no-cache' });
    res.end(buf);
  } catch { res.writeHead(404); res.end('nf'); }
}).listen(0);
const URL0 = `http://localhost:${server.address().port}${PREFIX}`;

let failed = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) failed++; };

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await browser.newContext({ permissions: ['microphone'], viewport: { width: 412, height: 860 }, acceptDownloads: true });
// huggingface.co bloque les navigateurs headless (captcha AWS WAF, HTTP 405) : on sert donc les fichiers de voix depuis tests/voices,
// déjà vérifiés par SHA-256 à l'étape de synthèse. L'app les télécharge avec son VRAI code (progression, taille, SHA-256).
const VOICES_DIR = norm(new URL('./voices', import.meta.url));
let blockNext = 0;          // > 0 : simule le blocage (page HTML de vérification, HTTP 405) pour les N prochaines requêtes
let hfServed = 0;
await ctx.route('https://huggingface.co/**', async (route) => {
  if (blockNext > 0) {
    blockNext--;
    return route.fulfill({ status: 405, contentType: 'text/html; charset=UTF-8', body: '<html><title>Human Verification</title></html>' });
  }
  const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
  try {
    const body = await readFile(join(VOICES_DIR, name)); hfServed++;
    await route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'content-length': String(body.length), 'access-control-allow-origin': '*' }, body });
  } catch { await route.fulfill({ status: 404, contentType: 'text/plain', body: 'absent de tests/voices : ' + name }); }
});
const page = await ctx.newPage();
page.on('pageerror', (e) => { console.log('pageerror:', e.message); failed++; });
page.on('dialog', (d) => d.accept());
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text()); });

// waitForFunction ne sait pas attendre une promesse : on interroge la page jusqu'à ce que la condition (async) soit vraie
const until = async (fn, timeout = 180000) => {
  const t0 = Date.now();
  while (!(await page.evaluate(fn))) { if (Date.now() - t0 > timeout) throw new Error('délai dépassé : ' + fn.toString().slice(0, 120)); await page.waitForTimeout(500); }
};
const gen = async (lang, voice, text) => {
  await page.click('[data-tab=gen]'); await page.waitForSelector('#txt');
  await page.click(`#lang button[data-l=${lang}]`);
  if (voice) await page.selectOption('#voice', voice);
  await page.fill('#txt', text);
  await page.click('#go');
  await page.waitForSelector('#result:not(.hidden)', { timeout: 300000 });
  return page.textContent('#rinfo');
};
const installVoice = async (id) => {
  await page.click('[data-tab=voices]');
  const card = page.locator(`.vcard[data-id="${id}"]`);
  await card.waitFor();
  await card.locator('[data-a=dl]').click();
  await page.waitForSelector(`.vcard[data-id="${id}"] .pill.done`, { timeout: 600000 });
};

await page.goto(URL0);
await page.waitForSelector('#txt');
ok((await page.title()).includes('Vwa Kreyòl'), 'page chargée : ' + await page.title());
ok((await page.textContent('.foot')).includes('Lepolo'), 'signature « Développé par Lepolo » (pied de page)');
const man = await (await fetch(URL0 + 'manifest.webmanifest')).json();
ok(man.id === 'com.lepolo.vwakreyol' && man.display === 'standalone', 'manifest PWA : ' + man.id);

// service worker + précache
await page.evaluate(() => navigator.serviceWorker.ready);
await until(async () => (await caches.keys()).some((k) => k.startsWith('vwa-app-')) && (await caches.keys()).includes('vwa-rt-v1') && !!navigator.serviceWorker.controller, 120000);
await page.waitForTimeout(8000);
const cached = await page.evaluate(async () => { const out = []; for (const k of await caches.keys()) if (k.startsWith('vwa-app-') || k === 'vwa-rt-v1') out.push(...(await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)); return out; });
ok(cached.some((u) => u.endsWith('ort-wasm-simd-threaded.wasm')) && cached.some((u) => u.endsWith('piper_phonemize.data')) && cached.some((u) => u.endsWith('index.html') || u.endsWith('/')), `précache app + ONNX + espeak-ng : ${cached.length} fichiers`);

// langue de l'interface
await page.selectOption('#ui-lang', 'fr');
ok((await page.getAttribute('html', 'lang')) === 'fr' && (await page.textContent('[data-tab=gen]')).includes('Générer'), 'interface en français');
await page.selectOption('#ui-lang', 'ht');
ok((await page.textContent('[data-tab=gen]')).includes('Jenere'), 'interface en créole');

// ---- voix créole ----
await page.click('#lang button[data-l=ht]');
await page.click('#dl');
await page.waitForSelector('#setup.hidden', { state: 'attached', timeout: 300000 });
ok(true, 'voix créole de base téléchargée et mise en cache');
let info = await gen('ht', 'base', 'Bonjou tout moun. Mwen gen 3 pitit, e yo gen 12 an. Sa koute 500 goud!');
ok(/fraz/.test(info), 'synthèse créole : ' + info);

// ---- deux voix françaises (installation unique, vérification SHA-256) ----
// serveur qui bloque : message clair créole + français et bouton Réessayer (aucune voix enregistrée), puis réessai réussi
{
  const id = 'cat:' + FR_VOICES[0];
  await page.click('[data-tab=voices]');
  const card = page.locator(`.vcard[data-id="${id}"]`); await card.waitFor();
  blockNext = 2; await card.locator('[data-a=dl]').click();
  await page.waitForFunction((i) => /Sèvè vwa a bloke/.test(document.querySelector(`.vcard[data-id="${i}"]`).textContent), id, { timeout: 60000 });
  const txt = await card.textContent();
  ok(txt.includes('Le serveur des voix a bloqué le téléchargement') && /Réessayer|Eseye ankò/.test(txt), 'serveur bloqué : message créole + français et bouton Réessayer');
  ok(!(await card.locator('.pill.done').count()), 'blocage : aucune voix enregistrée');
  blockNext = 0;
}
for (const v of FR_VOICES) { await installVoice('cat:' + v); ok(true, 'voix française installée (SHA-256 vérifié) : ' + v); }
await page.selectOption('#ui-lang', 'fr');   // les libellés « phrases » sont en français quand l'interface est en français
for (const v of FR_VOICES) {
  info = await gen('fr', 'cat:' + v, "Bonjour tout le monde. Nous sommes le 12/05/2025 et il est 14h30. Cela coûte 1 500 gourdes, M. Dupont !");
  ok(/phrases/.test(info), `synthèse française [${v}] : ${info}`);
}
await page.screenshot({ path: join(OUT, 'generator-fr.png') });
await page.selectOption('#ui-lang', 'ht');
// réglages par défaut : vitesse mémorisée par voix (français ×0,90, créole ×1,00) et pauses de ponctuation
await page.click('[data-tab=gen]'); await page.click('#lang button[data-l=fr]');
ok((await page.inputValue('#speed')) === '0.9', 'vitesse par défaut des voix françaises : ×0,90');
ok((await page.inputValue('#p-comma')) === '0.15' && (await page.inputValue('#p-semi')) === '0.25' && (await page.inputValue('#p-ellipsis')) === '0.4' && (await page.inputValue('#p-para')) === '0.8', 'pauses de ponctuation par défaut : 0,15 / 0,25 / 0,4 / 0,8 s');
ok(await page.isChecked('#p-rise'), 'montée des questions activée par défaut en français');
await page.click('#lang button[data-l=ht]');
ok((await page.inputValue('#speed')) === '1' && !(await page.isChecked('#p-rise')), 'créole : vitesse ×1,00 et montée des questions désactivée par défaut');
await page.click('#lang button[data-l=fr]');

// dictionnaire français pré-rempli
await page.click('[data-tab=dict]'); await page.click('#lang button[data-l=fr]');
const dictTxt = await page.textContent('#list');
ok(['Lepolo', 'Caracol', 'CODEVI'].every((w) => dictTxt.includes(w)), 'dictionnaire FR pré-rempli (Lepolo, Caracol, CODEVI…)');

// studio : enregistrements séparés par langue
await page.click('[data-tab=studio]'); await page.waitForSelector('#sent');
await page.click('#lang button[data-l=fr]');
const frSentence = await page.textContent('#sent');
ok(/[a-zé]/i.test(frSentence) && !/^\d/.test(frSentence), 'studio FR : « ' + frSentence + ' »');
await page.click('#rec'); await page.waitForTimeout(2500); await page.click('#rec');
await page.waitForSelector('#qa small', { timeout: 15000 });
await page.click('#keep'); await page.waitForTimeout(400);
ok((await page.textContent('#pn')).trim() === '1', 'studio FR : 1 phrase enregistrée');
await page.click('#lang button[data-l=ht]'); await page.waitForTimeout(400);
ok((await page.textContent('#pn')).trim() === '0', 'studio KR : compteur séparé (0)');
await page.click('#lang button[data-l=fr]'); await page.waitForTimeout(400);
ok((await page.textContent('#pn')).trim() === '1', 'studio FR : compteur conservé (1)');
await page.screenshot({ path: join(OUT, 'studio-fr.png') });

// export / import de toutes les voix
await page.click('[data-tab=voices]'); await page.waitForSelector('#exp');
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 300000 }), page.click('#exp')]);
const exportPath = join(OUT, 'voix.zip'); await dl.saveAs(exportPath);
const exportSize = (await stat(exportPath)).size;
ok(exportSize > 100e6, `export des voix : ${(exportSize / 1048576).toFixed(0)} Mo`);
await page.click(`.vcard[data-id="cat:${FR_VOICES[0]}"] [data-a=del]`);
await page.waitForSelector(`.vcard[data-id="cat:${FR_VOICES[0]}"] [data-a=dl]`);
await page.setInputFiles('#impall', exportPath);
await page.waitForSelector(`.vcard[data-id="cat:${FR_VOICES[0]}"] [data-a=del]`, { timeout: 300000 });
ok(true, 'import des voix : la voix supprimée est restaurée, les autres (déjà installées) restent inchangées');

// ---- MODE HORS LIGNE ----
await ctx.setOffline(true);
await page.reload(); await page.waitForSelector('#net', { timeout: 30000 });   // l'app rouvre l'onglet précédent (Voix) : on attend le pied de page, gen() ouvre le générateur
ok((await page.textContent('#net')).toLowerCase().includes('liy') || (await page.textContent('#net')).toLowerCase().includes('ligne'), 'indicateur hors ligne');
info = await gen('ht', 'base', 'Ala bèl jou sa a!'); ok(true, 'synthèse créole HORS LIGNE : ' + info);
for (const v of FR_VOICES) { info = await gen('fr', 'cat:' + v, 'Quelle belle journée !'); ok(true, `synthèse française HORS LIGNE [${v}] : ${info}`); }

// ---- MISE À JOUR DE L'APP : les voix et enregistrements doivent survivre ----
const snapshot = () => page.evaluate(async () => {
  const sha = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const db = await new Promise((res, rej) => { const r = indexedDB.open('com.lepolo.vwakreyol'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = (store) => new Promise((res) => { const t = db.transaction(store).objectStore(store); const k = t.getAllKeys(), v = t.getAll(); v.onsuccess = () => res(k.result.map((key, i) => [key, v.result[i]])); });
  const voices = await all('voices'); const recs = await all('recs');
  const mc = await (await caches.open('vwa-models-v1')).match(new URL('models/mms-hat.onnx', document.baseURI).href);
  const vs = {}; for (const [k, v] of voices) vs[k] = { sha: await sha(await v.onnx.arrayBuffer()), added: v.added };
  return { voices: vs, recs: Object.fromEntries(await Promise.all(recs.map(async ([k, v]) => [k, await sha(await v.wav.arrayBuffer())]))), baseSize: mc ? (await mc.blob()).size : 0, appCaches: (await caches.keys()).filter((x) => x.startsWith('vwa-app-')) };
});
const before = await snapshot();
ok(Object.keys(before.voices).length >= FR_VOICES.length && Object.keys(before.recs).length === 1 && before.baseSize > 1e8, `avant mise à jour : ${Object.keys(before.voices).length} voix FR, 1 enregistrement, modèle créole ${(before.baseSize / 1048576).toFixed(0)} Mo`);

await rm(DIST2, { recursive: true, force: true }); await cp(DIST, DIST2, { recursive: true });
const sw = await rf(join(DIST2, 'sw.js'), 'utf8');
await writeFile(join(DIST2, 'sw.js'), sw.replace(/const VERSION = '[^']+'/, "const VERSION = 'v2-test-update'"));
await writeFile(join(DIST2, 'update-marker.txt'), 'nouvelle version de l\'application');
root = DIST2;                       // le serveur sert maintenant la « nouvelle version »
await ctx.setOffline(false);
await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
await until(async () => (await caches.keys()).includes('vwa-app-v2-test-update') && !(await caches.keys()).some((k) => k.startsWith('vwa-app-') && k !== 'vwa-app-v2-test-update'), 180000);
await page.reload(); await page.waitForSelector('#txt');
const after = await snapshot();
ok(after.appCaches.length === 1 && after.appCaches[0] === 'vwa-app-v2-test-update', 'nouvelle version installée, ancien cache d\'app supprimé : ' + after.appCaches);
ok(JSON.stringify(after.voices) === JSON.stringify(before.voices), 'voix françaises IDENTIQUES après mise à jour (SHA-256 + date d\'installation inchangés)');
ok(JSON.stringify(after.recs) === JSON.stringify(before.recs), 'enregistrement du studio IDENTIQUE après mise à jour');
ok(after.baseSize === before.baseSize, 'modèle créole de base inchangé après mise à jour');
await ctx.setOffline(true);
info = await gen('fr', 'cat:' + FR_VOICES[1], 'Les voix restent les mêmes après la mise à jour.'); ok(true, 'synthèse FR hors ligne après mise à jour : ' + info);
info = await gen('ht', 'base', 'Vwa yo rete menm jan.'); ok(true, 'synthèse créole hors ligne après mise à jour : ' + info);

await browser.close(); server.close();
await rm(DIST2, { recursive: true, force: true });
if (failed) { console.log(`\n${failed} échec(s)`); process.exit(1); }
console.log('\nE2E OK');

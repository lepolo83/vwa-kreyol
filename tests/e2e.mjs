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

// ---- « Montre-moi comment on dit » (micro simulé, HORS LIGNE) : enregistrer un mot, comparer, garder, générer avec le clip ----
{
  const idb = (fn, arg) => page.evaluate(async ([src, a]) => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('com.lepolo.vwakreyol'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return await (new Function('db', 'a', 'return (' + src + ')(db, a)'))(db, a);
  }, [fn.toString(), arg]);
  ok(await page.evaluate(() => !navigator.onLine), 'scénario « Montre-moi » : application HORS LIGNE');
  await page.click('[data-tab=dict]'); await page.waitForSelector('#teach');
  await page.click('#lang button[data-l=ht]');
  await page.click('#teach'); await page.waitForSelector('#tw');
  await page.fill('#tw', 'Lepolo');
  await page.click('#trec'); await page.waitForTimeout(2500); await page.click('#trec');
  await page.waitForSelector('#tqa small', { timeout: 15000 });
  ok(!(await page.isDisabled('#tmine')) && !(await page.isDisabled('#tgen')), 'mot enregistré au micro simulé (22 050 Hz, contrôle qualité affiché)');
  await page.click('#tgen');
  await page.waitForFunction(() => document.querySelectorAll('#tlist .vrow').length >= 7, null, { timeout: 600000 });
  const nrows = await page.locator('#tlist .vrow').count();
  ok(nrows >= 7 && nrows <= 11, `variantes générées et classées (${nrows} dont le mot d'origine)`);
  const scores = await page.$$eval('#tlist .vrow .pill', (ps) => ps.map((p) => +p.textContent.match(/(\d+)%/)[1]));
  ok(scores[0] === 100 && scores.every((x, i) => i === 0 || x <= scores[i - 1]), 'classement acoustique local (MFCC + DTW) : la plus proche en premier, ordre décroissant ' + scores.join(','));
  ok((await page.textContent('#thint')).length > 10 && !(await page.isHidden('#thint')), 'classement présenté comme une suggestion');
  await page.click('#tlist .vrow[data-i="1"] [data-a=chain]');   // lecture enchaînée « ma voix → variante »
  await page.click('#tlist .vrow[data-i="1"] [data-a=pick]');
  const picked = await page.inputValue('#tchosen');
  await page.fill('#tchosen', 'lèpolo');                           // réécriture modifiée à la main
  await page.click('#tlisten'); await page.waitForTimeout(1500);
  ok(picked.length > 0 && (await page.inputValue('#tchosen')) === 'lèpolo', 'variante choisie : « ' + picked + ' » puis modifiée à la main : lèpolo');
  ok(!(await page.isHidden('#tuse')) && /voix de synthèse|vwa sentèz/i.test(await page.textContent('#tfinal')), 'option « utiliser mon enregistrement » + note affichées');
  await page.check('#tuse');
  await page.click('#tkeep');
  await page.waitForSelector('#list .item', { timeout: 15000 });
  const listTxt = await page.textContent('#list');
  ok(listTxt.includes('Lepolo') && listTxt.includes('lèpolo'), 'mot gardé dans le dictionnaire créole');
  const saved = await idb(async (db) => {
    const get = (st, k) => new Promise((res) => { const r = db.transaction(st).objectStore(st).get(k); r.onsuccess = () => res(r.result); });
    const rec = await get('recs', 'mw0001'), words = await get('kv', 'mywords_ht'), dict = await get('kv', 'dict');
    return { dur: rec?.dur || 0, bytes: rec ? rec.wav.size : 0, text: rec?.text, words, entry: dict.find((e) => e.from === 'Lepolo') };
  });
  ok(saved.bytes > 10000 && saved.dur > 1, `enregistrement conservé (${saved.dur.toFixed(1)} s)`);
  ok(saved.words?.[0]?.sentences?.length === 3 && saved.words[0].sentences.every((x) => x.text.includes('Lepolo')), '3 phrases générées contenant le mot');
  ok(saved.entry?.useVoice === true && saved.entry?.clip === 'mw0001' && saved.entry.to === 'lèpolo', 'entrée du dictionnaire : options useVoice + clip');
  // Studio : catégorie « Mo mwen yo / Mes mots »
  await page.click('[data-tab=studio]'); await page.waitForSelector('#sent');
  await page.click('#lang button[data-l=ht]'); await page.selectOption('#flt', 'mine'); await page.waitForTimeout(400);
  ok((await page.textContent('#cat')).includes('Mes mots') && (await page.textContent('#sent')).includes('Lepolo') && (await page.textContent('#cat')).includes('✅'), 'Studio : « Mes mots » contient le mot enregistré');
  ok((await page.textContent('#pos')).trim() === '1 / 4', 'Studio : « Mes mots » contient exactement 4 éléments : le mot + ses 3 phrases (' + (await page.textContent('#pos')).trim() + ')');
  const mwTexts = [];
  for (let i = 0; i < 4; i++) {
    await idb(async (db, k) => new Promise((r) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(k, 'studio_idx'); t.oncomplete = r; }), i);
    await page.click('#lang button[data-l=fr]'); await page.click('#lang button[data-l=ht]'); await page.waitForTimeout(300);
    mwTexts.push((await page.textContent('#sent')).trim());
  }
  ok(mwTexts[0] === 'Lepolo' && mwTexts.slice(1).every((x) => x.includes('Lepolo')), 'Studio : les 4 éléments contiennent le mot enseigné : ' + mwTexts.join(' | '));
  await page.selectOption('#flt', 'all');
  // génération avec le clip inséré (voix créole de base, hors ligne)
  info = await gen('ht', 'base', 'Bonjou Lepolo ak tout moun. Mwen kontan wè Lepolo.');
  ok(/🎤/.test(info) && /2/.test(info.split('🎤')[1]), 'phrase générée avec 2 clips insérés : ' + info);
  info = await gen('ht', 'base', 'Bonjou tout moun.');
  ok(!/🎤/.test(info), 'sans le mot : synthèse normale inchangée : ' + info);
  // décocher « utiliser ma voix » : retour à la synthèse
  await page.click('[data-tab=dict]'); await page.waitForSelector('#list input[data-a=use]');
  await page.uncheck('#list input[data-a=use]');
  info = await gen('ht', 'base', 'Bonjou Lepolo.');
  ok(!/🎤/.test(info), 'option décochée : le mot est synthétisé : ' + info);
  await page.click('[data-tab=dict]'); await page.check('#list input[data-a=use]');
  // export du dictionnaire (JSON) avec les nouvelles options
  const [dd] = await Promise.all([page.waitForEvent('download'), page.click('#exp')]);
  const dj = JSON.parse(await readFile(await dd.path(), 'utf8'));
  ok(dj.entries.some((e) => e.from === 'Lepolo' && e.useVoice === true && e.clip === 'mw0001'), 'export JSON du dictionnaire : useVoice + clip');
  // export / import des voix et données : le clip est dans l'archive, puis restauré
  await page.click('[data-tab=voices]'); await page.waitForSelector('#exp');
  const [dz] = await Promise.all([page.waitForEvent('download', { timeout: 300000 }), page.click('#exp')]);
  const zp = join(OUT, 'voix-avec-clips.zip'); await dz.saveAs(zp);
  const zb = await readFile(zp);
  ok(zb.includes(Buffer.from('data/clips/mw0001.wav')) && zb.includes(Buffer.from('data/mydata.json')), 'archive voix + données : clip et « Mes mots » inclus');
  await idb(async (db) => { await new Promise((r) => { const t = db.transaction('recs', 'readwrite'); t.objectStore('recs').delete('mw0001'); t.oncomplete = r; }); await new Promise((r) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete('mywords_ht'); t.oncomplete = r; }); });
  await page.setInputFiles('#impall', zp);
  await until(async () => (await new Promise((res) => { const q = indexedDB.open('com.lepolo.vwakreyol'); q.onsuccess = () => { const r = q.result.transaction('recs').objectStore('recs').get('mw0001'); r.onsuccess = () => res(!!r.result); }; })), 300000);
  const back = await idb(async (db) => new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get('mywords_ht'); r.onsuccess = () => res(r.result?.length || 0); }));
  ok(back === 1, 'import : enregistrement et liste « Mes mots » restaurés depuis l\'archive');
}

// ---- « Montre-moi » sans voix installée : encadré, téléchargement direct de la voix recommandée, rien n'est perdu ----
{
  for (const v of FR_VOICES) { await page.click('[data-tab=voices]'); await page.click(`.vcard[data-id="cat:${v}"] [data-a=del]`); await page.waitForSelector(`.vcard[data-id="cat:${v}"] [data-a=dl]`); }
  ok(true, 'voix françaises supprimées pour tester le cas « aucune voix »');
  await page.click('[data-tab=dict]'); await page.waitForSelector('#teach');
  // les messages (toast) restent au-dessus de la barre d'onglets, sans la recouvrir
  await page.click('#add');
  await page.waitForSelector('#toast.show');
  const rects = await page.evaluate(() => { const a = document.querySelector('#toast').getBoundingClientRect(), b = document.querySelector('.tabs').getBoundingClientRect(); return { toastBottom: a.bottom, tabsTop: b.top, text: document.querySelector('#toast').textContent }; });
  ok(rects.toastBottom <= rects.tabsTop && rects.text.length > 3, `toast au-dessus de la barre d'onglets (bas ${rects.toastBottom.toFixed(0)} ≤ haut ${rects.tabsTop.toFixed(0)})`);
  await page.click('#teach'); await page.waitForSelector('#tw');
  await page.click('#tlang button[data-l=fr]');
  await page.waitForFunction(() => document.querySelector('#tvbox').style.display !== 'none');
  const boxTxt = await page.textContent('#tvbox');
  ok(/Ou poko gen vwa pou lang sa a/.test(boxTxt) && /Aucune voix installée pour cette langue/.test(boxTxt) && /Telechaje vwa a/.test(boxTxt) && /Télécharger la voix/.test(boxTxt), 'encadré affiché dès l\'ouverture, avant tout enregistrement (créole + français)');
  await page.fill('#tw', 'bonjour');
  await page.click('#trec'); await page.waitForTimeout(2500); await page.click('#trec');
  await page.waitForSelector('#tqa small', { timeout: 15000 });
  ok(await page.isDisabled('#tgen') && !(await page.isDisabled('#tmine')), 'sans voix : « Jenere varyant yo » désactivé, enregistrement fait');
  await ctx.setOffline(false);   // le téléchargement de la voix a, par nature, besoin du réseau
  await page.click('#tvdl');
  await page.waitForFunction(() => document.querySelector('#tvbox').style.display === 'none', null, { timeout: 600000 });
  ok(true, 'voix recommandée (siwis medium) téléchargée depuis l\'encadré, encadré masqué');
  ok((await page.inputValue('#tw')) === 'bonjour' && !(await page.isDisabled('#tmine')) && !(await page.isDisabled('#tgen')), 'mot tapé et enregistrement conservés, « Jenere varyant yo » réactivé');
  await page.click('#tgen');
  await page.waitForFunction(() => document.querySelectorAll('#tlist .vrow').length >= 7, null, { timeout: 600000 });
  ok(true, 'variantes françaises générées avec la voix téléchargée');
}

await browser.close(); server.close();
await rm(DIST2, { recursive: true, force: true });
if (failed) { console.log(`\n${failed} échec(s)`); process.exit(1); }
console.log('\nE2E OK');

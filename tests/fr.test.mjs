import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { numberToFrench, ordinalFr, normalizeFrench } from '../src/lib/normalize_fr.js';
import { phonemizeBatch } from '../src/lib/espeak.js';
import { phonemesToIds } from '../src/lib/g2p.js';
import { makeZip } from '../src/lib/zip.js';
import { readZip } from '../src/lib/zipread.js';
import { keys, has } from '../src/i18n.js';
import { DEFAULT_ENTRIES_FR, DEFAULT_ENTRIES, applyDictionary } from '../src/lib/pronounce.js';

const J = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

test('nombres français', () => {
  const cases = { 0: 'zéro', 21: 'vingt et un', 71: 'soixante et onze', 80: 'quatre-vingts', 81: 'quatre-vingt-un', 91: 'quatre-vingt-onze', 100: 'cent', 200: 'deux cents', 201: 'deux cent un', 280: 'deux cent quatre-vingts', 1000: 'mille', 2025: 'deux mille vingt-cinq', 80000: 'quatre-vingt mille', 1500000: 'un million cinq cent mille', 2000000: 'deux millions' };
  for (const [n, w] of Object.entries(cases)) assert.equal(numberToFrench(+n), w, String(n));
  assert.equal(numberToFrench(21, { fem: true }), 'vingt et une');
  assert.deepEqual([1, 2, 3, 5, 9, 21, 80].map((n) => ordinalFr(n)), ['premier', 'deuxième', 'troisième', 'cinquième', 'neuvième', 'vingt et unième', 'quatre-vingtième']);
});
test('normalisation française', () => {
  const n = normalizeFrench;
  assert.equal(n('M. Dupont'), 'Monsieur Dupont');
  assert.match(n('Mme Joseph et Dr Pierre'), /Madame Joseph et Docteur Pierre/);
  assert.match(n('le 12/05/2025 à 14h30'), /douze mai deux mille vingt-cinq à quatorze heures trente/);
  assert.match(n('1 500 €'), /mille cinq cents euros/);
  assert.match(n('1 € et 25,50 $'), /un euro et vingt-cinq dollars cinquante/);
  assert.match(n('500 gourdes'), /cinq cents gourdes/);
  assert.match(n('50 %'), /cinquante pour cent/);
  assert.match(n('le 1er mai, 2e étage'), /premier mai, deuxième étage/);
  assert.match(n('21 heures'), /vingt et une heures/);
  assert.match(n('3,5 km'), /trois virgule cinq kilomètres/);
  assert.match(n('Appelez le 06 12 34 56 78'), /zéro six douze trente-quatre cinquante-six soixante-dix-huit/);
  assert.ok(!/\d/.test(n('En 1990, 2 filles et 12 garçons 😀, n° 4 & 5 + 6 = 11.')));
});
test('corpus français', () => {
  const c = J('../src/data/corpus_fr.json');
  assert.ok(c.length >= 1500, 'au moins 1500 phrases : ' + c.length);
  const seen = new Set();
  const cats = new Set();
  for (const s of c) {
    const w = s.text.trim().split(/\s+/).length;
    assert.ok(w >= 5 && w <= 20, s.text);
    assert.ok(!/\d/.test(s.text), 'chiffre : ' + s.text);
    assert.ok(!seen.has(s.text.toLowerCase()), 'doublon : ' + s.text); seen.add(s.text.toLowerCase());
    cats.add(s.cat);
  }
  for (const k of ['Vie quotidienne', 'Questions', 'Exclamations', 'Nombres en lettres', 'Chrétien', 'Annonces', 'Narration']) assert.ok(cats.has(k), k);
});

// ---- phonémisation espeak-ng « fr » (WASM) en Node : même code que le navigateur ----
const require = createRequire(import.meta.url);
const base = new URL('../node_modules/@diffusionstudio/piper-wasm/build/', import.meta.url);
const create = require(new URL('piper_phonemize.js', base).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const locate = (f) => new URL(f, base).pathname.replace(/^\/([A-Za-z]:)/, '$1');

test('espeak fr : phonèmes + ids Piper', async () => {
  const ph = await phonemizeBatch(create, ['Bonjour tout le monde.', 'La montagne est belle !'], 'fr', locate);
  assert.equal(ph.length, 2);
  assert.equal(ph[0].join(''), 'bɔ̃ʒˈuʁ tulmˈɔ̃d.');
  const cfg = J('./fr_voice_cfg.json');
  const ids = phonemesToIds(ph[1], cfg.phoneme_id_map, cfg.vowel_clusters);
  assert.equal(ids[0], 1); assert.equal(ids.at(-1), 2); assert.ok(ids.length > 20);
});
test('espeak fr : tout le corpus (lots), tous les sons français couverts', async () => {
  const c = J('../src/data/corpus_fr.json');
  const ph = await phonemizeBatch(create, c.map((x) => x.text), 'fr', locate);
  assert.equal(ph.length, c.length);
  const cnt = {};
  for (const p of ph) for (const x of p) cnt[x] = (cnt[x] || 0) + 1;
  const need = ['a', 'ɑ', 'e', 'ɛ', 'ə', 'ø', 'œ', 'i', 'o', 'ɔ', 'u', 'y', '̃', 'j', 'w', 'p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 's', 'z', 'ʃ', 'ʒ', 'm', 'n', 'ɲ', 'l', 'ʁ'];
  for (const p of need) assert.ok((cnt[p] || 0) >= 10, `son « ${p} » trop rare : ${cnt[p] || 0}`);
  const cfg = J('./fr_voice_cfg.json');
  for (const k of Object.keys(cnt)) if (!cfg.phoneme_id_map[k] && !' '.includes(k)) assert.fail('phonème inconnu du modèle : ' + k);
});
test('dictionnaire français pré-rempli', async () => {
  assert.ok(DEFAULT_ENTRIES_FR.length >= 15);
  for (const n of ['Lepolo', 'Caracol', 'CODEVI']) assert.ok(DEFAULT_ENTRIES_FR.some((e) => e.from === n), n);
  assert.ok(DEFAULT_ENTRIES.some((e) => e.from === 'Lepolo'));
  assert.equal(applyDictionary('Direction de CODEVI à Caracol.', DEFAULT_ENTRIES_FR), 'Direction de Codévi à Caracol.');
});

test('catalogue de voix figé (révision épinglée, SHA-256)', () => {
  const cat = J('../src/data/voices-catalog.json');
  assert.match(cat.revision, /^[0-9a-f]{40}$/);
  assert.ok(cat.voices.length >= 4);
  assert.ok(cat.voices.filter((v) => v.quality === 'medium').length >= 4, 'voix medium');
  for (const v of cat.voices) {
    assert.match(v.sha256, /^[0-9a-f]{64}$/); assert.match(v.json_sha256, /^[0-9a-f]{64}$/);
    assert.ok(v.size > 1e7 && v.espeak === 'fr' && v.id.startsWith('fr_FR-') && /License:/i.test(v.card), v.id);
  }
});
test('ZIP écriture + lecture (export/import de voix)', async () => {
  const files = [{ name: 'vwa-voices.json', data: new TextEncoder().encode('{"a":1}') }, { name: 'voices/x/model.onnx', data: new Uint8Array(100000).map((_, i) => i % 251) }];
  const z = makeZip(files);
  const r = await readZip(z);
  assert.deepEqual(r.map((f) => f.name), files.map((f) => f.name));
  assert.deepEqual(new Uint8Array(await r[1].blob.arrayBuffer()), files[1].data);
  assert.equal(await r[0].blob.text(), '{"a":1}');
});

test('i18n : toutes les clés utilisées existent en créole ET en français', () => {
  const used = new Set();
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = d + '/' + f.name; if (f.isDirectory()) walk(p); else if (/\.(js)$/.test(f.name)) { const s = readFileSync(p, 'utf8'); for (const m of s.matchAll(/\b(?:t|t2|L)\('([a-z0-9._]+)'/g)) used.add(m[1]); } } };
  walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const m of html.matchAll(/data-i18n(?:-l)?="([^"]+)"/g)) used.add(m[1]);
  used.delete('vo.example.'); // clé construite dynamiquement : vo.example.ht / .fr
  for (const k of ['vo.example.ht', 'vo.example.fr', 'gen.setup.title.ht', 'gen.setup.title.fr', 'gen.setup.text.ht', 'gen.setup.text.fr']) used.add(k);
  for (const k of ['silence', 'clip', 'low', 'noisebad', 'noisewarn', 'short', 'long']) used.add('q.' + k);
  const missing = [...used].filter((k) => !has(k));
  assert.deepEqual(missing, [], 'clés manquantes : ' + missing.join(', '));
  assert.ok(keys().length > 150);
});

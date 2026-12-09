// Produit les ids de phonèmes Piper pour des phrases françaises, avec le MÊME code que l'application
// (normalisation française -> espeak-ng WASM -> table de phonèmes de la voix). Usage : node tests/make_fr_ids.mjs cfg1.json [cfg2.json…]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { normalizeFrench, splitSentences } from '../src/lib/normalize_fr.js';
import { phonemizeBatch } from '../src/lib/espeak.js';
import { phonemesToIds } from '../src/lib/g2p.js';

const require = createRequire(import.meta.url);
const dir = new URL('../node_modules/@diffusionstudio/piper-wasm/build/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const create = require(dir + 'piper_phonemize.js');
const SENTENCES = [
  'Bonjour tout le monde, bienvenue dans Vwa Kreyòl.',
  "Aujourd'hui, nous sommes le 12/05/2025 et il est 14h30.",
  'Cela coûte 1 500 gourdes, soit 12 dollars.',
  'Seigneur, merci pour ta fidélité chaque matin.',
  'Pourquoi la montagne est-elle si belle en automne ?',
  'M. Dupont et Mme Joseph arrivent à 21 heures.',
];
const texts = SENTENCES.flatMap((s) => splitSentences(normalizeFrench(s)));
const ph = await phonemizeBatch(create, texts, 'fr', (f) => dir + f);
const out = {};
for (const p of process.argv.slice(2)) {
  const cfg = JSON.parse(readFileSync(p, 'utf8'));
  out[p] = texts.map((text, i) => ({ text, ids: phonemesToIds(ph[i], cfg.phoneme_id_map, cfg.vowel_clusters || [], { bosPad: true }) }));
}
process.stdout.write(JSON.stringify(out));

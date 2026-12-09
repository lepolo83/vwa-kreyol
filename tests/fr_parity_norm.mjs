// Lit sur stdin une liste JSON de textes bruts français ; écrit pour chacun la normalisation de l'app,
// les phrases et les propositions (segments) à phonémiser. Utilisé par gen_fr_parity.py (génération UNIQUE du fixture).
import { readFileSync } from 'node:fs';
import { normalizeFrench } from '../src/lib/normalize_fr.js';
import { splitSentences } from '../src/lib/normalize.js';
import { buildSegments } from '../src/lib/plan.js';

const raws = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(raws.map((raw) => {
  const norm = normalizeFrench(raw);
  return { raw, norm, sentences: splitSentences(norm), segments: buildSegments(norm).map((s) => s.phon) };
})));

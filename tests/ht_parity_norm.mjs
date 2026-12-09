// Même rôle que fr_parity_norm.mjs pour le créole (normalisation créole de l'app + phrases + propositions).
import { readFileSync } from 'node:fs';
import { normalizeText, splitSentences } from '../src/lib/normalize.js';
import { buildSegments } from '../src/lib/plan.js';

const raws = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(raws.map((raw) => {
  const norm = normalizeText(raw);
  return { raw, norm, sentences: splitSentences(norm), segments: buildSegments(norm).map((s) => s.phon) };
})));

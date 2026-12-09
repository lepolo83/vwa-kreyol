// Prépare la synthèse d'un texte français avec le code de l'app (mode « apres ») ou avec le comportement d'AVANT la correction (« avant »).
// Entrée (stdin) : { text, config (contenu du .onnx.json), mode: 'avant'|'apres', speed? }
// Sortie : { sr, scales:[noise,length,noiseW], segments:[{ids:[[...]], pauseAfter, text}] }
// Utilisé par tests/prosody_report.py (CI : WAV avant/après + mesures).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { normalizeFrench } from '../src/lib/normalize_fr.js';
import { splitSentences } from '../src/lib/normalize.js';
import { buildSegments } from '../src/lib/plan.js';
import { phonemizeBatch } from '../src/lib/espeak.js';
import { phonemesToIds, splitPhonemeSentences } from '../src/lib/g2p.js';
import { scalesFor, voiceBase, defaultSpeed, EXPR_DEFAULT } from '../src/lib/scales.js';

const require = createRequire(import.meta.url);
const dir = new URL('../node_modules/@diffusionstudio/piper-wasm/build/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const create = require(dir + 'piper_phonemize.js');
const { text, config, mode, speed } = JSON.parse(readFileSync(0, 'utf8'));
const cl = config.vowel_clusters || [];
let segs, scales, idsOf;

if (mode === 'avant') {
  // comportement d'avant : « ; » transformé en « , », une phrase = un segment, pas de PAD après BOS, vitesse ×1,00, anciennes échelles
  const legacyNorm = normalizeFrench(text).replace(/\s*;\s*/g, ', ');
  const sents = splitSentences(legacyNorm);
  segs = sents.map((s, i) => ({ text: s, phon: s, pauseAfter: i < sents.length - 1 ? 0.4 : 0 }));
  const b = voiceBase(config), e = EXPR_DEFAULT, v = speed ?? 1;
  scales = { noise: (0.2 + e * 0.9) * (b.noise / 0.667), length: b.length * (1 / Math.max(0.4, v)), noiseW: (0.3 + e) * (b.noiseW / 0.8) };
  idsOf = (ph) => [phonemesToIds(ph, config.phoneme_id_map, cl.filter((c) => c.length === 2))];
} else {
  segs = buildSegments(normalizeFrench(text));
  scales = scalesFor(voiceBase(config), speed ?? defaultSpeed('fr'), EXPR_DEFAULT);
  idsOf = (ph) => splitPhonemeSentences(ph).map((s) => phonemesToIds(s, config.phoneme_id_map, cl, { bosPad: true })).filter((x) => x.length >= 4);
}
const ph = await phonemizeBatch(create, segs.map((s) => s.phon), 'fr', (f) => dir + f);
process.stdout.write(JSON.stringify({
  sr: config.audio.sample_rate, scales: [scales.noise, scales.length, scales.noiseW],
  segments: segs.map((s, i) => ({ text: s.text, ids: idsOf(ph[i]), pauseAfter: s.pauseAfter, phonemes: ph[i].filter((p) => !' ,.;:?!-'.includes(p) && p !== 'ˈ' && p !== 'ˌ' && p !== 'ʲ').length })),
}));

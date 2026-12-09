// « Montre-moi comment on dit » : variantes phonétiques, MFCC/DTW sur signaux synthétiques, insertion du clip, « Mes mots », entrées du dictionnaire.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { makeVariants, syllabify } from '../src/lib/phonvar.js';
import { mfcc, dtw, rankBySimilarity } from '../src/lib/mfcc.js';
import { insertClip, prepareClip, speechRms, splitByClipWords, FADE_MS } from '../src/lib/clip.js';
import { makeSentences, upsertWord, studioItems, mergeWords, MYWORDS_CAT } from '../src/lib/mywords.js';
import { cleanEntry, mergeDictEntries } from '../src/lib/dictentries.js';
import { prepareRecording } from '../src/lib/wav.js';
import { keys, has } from '../src/i18n.js';
import { pickVoice, voiceStatus, RECOMMENDED } from '../src/lib/voicepick.js';

// ---------- variantes ----------
test('variantes : 6 à 10, toutes différentes du mot, sans doublon (créole et français)', () => {
  const ht = ['kreyòl', 'Bondye', 'mèsi anpil', 'lanmou', 'Lepolo', 'a', 'Zòn Kretyen', 'Sentespri'];
  const fr = ['bonjour', 'Pétionville', 'les amis', 'Caracol', 'cheval', 'x', 'Cap-Haïtien', 'beaucoup'];
  for (const [list, lang] of [[ht, 'ht'], [fr, 'fr']]) for (const w of list) {
    const v = makeVariants(w, lang);
    assert.ok(v.length >= 6 && v.length <= 10, `${lang} « ${w} » : ${v.length}`);
    assert.equal(new Set(v.map((x) => x.toLowerCase())).size, v.length, 'doublons : ' + w);
    assert.ok(v.every((x) => x.toLowerCase() !== w.toLowerCase()), 'identique au mot : ' + w);
  }
  assert.deepEqual(makeVariants('', 'ht'), []);
});
test('variantes créoles : e/è, o/ò, nasales, syllabes, lettres doublées', () => {
  const v = makeVariants('Bondye', 'ht');
  assert.ok(v.includes('bondyè'), 'e -> è');
  assert.ok(v.some((x) => /bòndye/.test(x)), 'o -> ò');
  assert.ok(v.some((x) => /^(bendye|bandye)$/.test(x)), 'nasale on -> en/an');
  assert.ok(v.some((x) => x.includes('-')), 'syllabes avec traits d\'union');
  assert.ok(v.some((x) => /bonndye|bondyee/.test(x)), 'lettres doublées');
  assert.ok(makeVariants('kreyòl', 'ht').some((x) => x === 'kreyol'), 'accent retiré / déplacé');
});
test('variantes françaises : équivalents phonétiques, syllabes, liaisons', () => {
  assert.ok(makeVariants('caracol', 'fr').includes('karacol'), 'c -> k');
  assert.ok(makeVariants('photo', 'fr').includes('foto') || makeVariants('photo', 'fr').some((x) => x.startsWith('fo')), 'ph -> f');
  assert.ok(makeVariants('bonjour', 'fr').some((x) => x.includes('-')), 'syllabes séparées');
  assert.ok(makeVariants('les amis', 'fr').includes('le-z-amis'), 'liaison');
});
test('syllabes', () => {
  assert.deepEqual(syllabify('kreyòl', 'aeèòoiu'), ['kre', 'yòl']);
  assert.deepEqual(syllabify('bondye', 'aeèòoiu'), ['bon', 'dye']);
  assert.deepEqual(syllabify('lanmou', 'aeèòoiu'), ['lan', 'mou']);
});

// ---------- MFCC / DTW sur signaux synthétiques ----------
const SR = 16000;
const FORM = { a: [750, 1200], i: [300, 2300], u: [320, 800], e: [500, 1800], o: [500, 900] };
// voyelle : source harmonique (f0) filtrée par deux formants gaussiens
function vowel(v, ms, { f0 = 120, gain = 0.3, sr = SR, shift = 1 } = {}) {
  const n = Math.round(sr * ms / 1000), out = new Float32Array(n), [F1, F2] = FORM[v];
  for (let h = 1; h * f0 < sr / 2 - 300; h++) {
    const f = h * f0;
    const a = Math.exp(-(((f - F1 * shift) / 150) ** 2)) + 0.7 * Math.exp(-(((f - F2 * shift) / 220) ** 2));
    if (a < 0.01) continue;
    for (let i = 0; i < n; i++) out[i] += a * Math.sin(2 * Math.PI * f * i / sr);
  }
  let pk = 0; for (const x of out) pk = Math.max(pk, Math.abs(x));
  for (let i = 0; i < n; i++) out[i] *= gain / pk * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n) * 0.8);
  return out;
}
const seq = (vs, ms, opt) => { const parts = vs.map((v) => vowel(v, ms, opt)); const gap = new Float32Array(Math.round((opt?.sr || SR) * 0.03)); const all = []; for (const p of parts) all.push(gap, p); all.push(gap); const o = new Float32Array(all.reduce((a, c) => a + c.length, 0)); let k = 0; for (const c of all) { o.set(c, k); k += c.length; } return o; };
const noisy = (x, amp, seed = 1) => { let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32 - 0.5); return x.map((v) => v + amp * r()); };

test('MFCC : vecteurs de 12 coefficients, moyenne ≈ 0 (CMVN)', () => {
  const m = mfcc(seq(['a', 'i', 'u'], 200), SR);
  assert.ok(m.length > 50 && m[0].length === 12);
  for (let d = 0; d < 12; d++) { const mean = m.reduce((a, f) => a + f[d], 0) / m.length; assert.ok(Math.abs(mean) < 1e-3); }
  assert.deepEqual(mfcc(new Float32Array(100), SR), []);
});
test('DTW : même suite de voyelles (autre vitesse, autre niveau, bruit) plus proche qu\'une autre suite', () => {
  const A = seq(['a', 'i', 'u'], 200);
  const same = noisy(seq(['a', 'i', 'u'], 260, { gain: 0.1 }), 0.004);      // plus lent, 3x plus faible, bruité
  const other = seq(['u', 'a', 'i'], 200);
  const other2 = seq(['o', 'e', 'e'], 200);
  const mA = mfcc(A, SR), dSame = dtw(mA, mfcc(same, SR)), dOther = dtw(mA, mfcc(other, SR)), dOther2 = dtw(mA, mfcc(other2, SR));
  assert.ok(dSame < dOther * 0.7 && dSame < dOther2 * 0.7, `same=${dSame.toFixed(2)} other=${dOther.toFixed(2)} other2=${dOther2.toFixed(2)}`);
  assert.ok(Math.abs(dtw(mA, mA)) < 1e-9, 'distance d\'un signal à lui-même = 0');
  assert.ok(Math.abs(dtw(mA, mfcc(same, SR)) - dtw(mfcc(same, SR), mA)) < 0.5, 'quasi symétrique');
});
test('rankBySimilarity : la bonne variante arrive en tête, taux d\'échantillonnage différents', () => {
  const ref = { samples: noisy(seq(['a', 'e', 'o'], 180), 0.003), sampleRate: SR };
  const cands = [
    { id: 'x', samples: seq(['u', 'i', 'a'], 180, { sr: 22050 }), sampleRate: 22050 },
    { id: 'bonne', samples: seq(['a', 'e', 'o'], 230, { sr: 22050, f0: 140, gain: 0.15 }), sampleRate: 22050 },
    { id: 'y', samples: seq(['i', 'i', 'u'], 180), sampleRate: SR },
  ];
  const r = rankBySimilarity(ref, cands);
  assert.equal(r[0].id, 'bonne');
  assert.equal(r[0].score, 100);
  assert.ok(r[1].score < 100 && r[2].distance >= r[1].distance);
});

// ---------- insertion du clip ----------
test('clip : rééchantillonné, même niveau RMS, fondus de 15 ms, pas de saturation', () => {
  const vr = 16000, cr = 44100;
  const tone = (n, a, f, sr) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(2 * Math.PI * f * i / sr));
  const before = tone(vr, 0.1, 220, vr), after = tone(vr, 0.1, 330, vr);            // voix de synthèse faible
  const clip = tone(cr, 0.9, 440, cr);                                              // clip fort, 44,1 kHz
  const out = insertClip(before, clip, cr, after, vr);
  const gap = Math.round(vr * 0.06), clipLen = Math.round(clip.length * vr / cr);
  assert.ok(Math.abs(out.length - (before.length + gap + clipLen + gap + after.length)) <= 2, 'longueur : ' + out.length);
  const seg = out.slice(before.length + gap, before.length + gap + clipLen);
  const ref = speechRms(before);
  const body = seg.slice(Math.round(vr * 0.05), seg.length - Math.round(vr * 0.05));
  assert.ok(Math.abs(speechRms(body) / ref - 1) < 0.05, `RMS clip ${speechRms(body).toFixed(4)} vs voix ${ref.toFixed(4)}`);
  // fondus : départ et fin à ~0, rampe linéaire sur 15 ms
  const k = Math.round(vr * FADE_MS / 1000);
  assert.ok(Math.abs(seg[0]) < 1e-6 && Math.abs(seg[seg.length - 1]) < 1e-3);
  const env = (a, b) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(seg[i])); return m; };
  assert.ok(env(0, Math.round(k / 4)) < 0.4 * env(k * 2, k * 3), 'montée progressive');
  assert.ok(env(seg.length - Math.round(k / 4), seg.length) < 0.4 * env(seg.length - k * 3, seg.length - k * 2), 'descente progressive');
  let pk = 0; for (const x of out) pk = Math.max(pk, Math.abs(x)); assert.ok(pk <= 0.98);
  // les parties de synthèse sont intactes
  assert.deepEqual(out.slice(0, before.length), before);
  assert.deepEqual(out.slice(out.length - after.length), after);
});
test('clip : limite la crête si le niveau voulu saturerait ; sans voisin, niveau inchangé', () => {
  const loud = Float32Array.from({ length: 16000 }, (_, i) => 0.9 * Math.sin(i / 5));
  const c = prepareClip(loud, 16000, 16000, 5, 15);                                  // niveau demandé absurde
  let pk = 0; for (const x of c) pk = Math.max(pk, Math.abs(x)); assert.ok(pk <= 0.98 + 1e-6);
  const alone = insertClip(null, loud, 16000, null, 16000);
  assert.equal(alone.length, loud.length);
});
test('texte : découpage autour des mots à enregistrement', () => {
  const dict = [{ from: 'Lepolo', to: 'lepolo', clip: 'mw0001', useVoice: true }, { from: 'Bondye', to: 'bondye', clip: 'mw0002', useVoice: false }, { from: 'Jezi', to: 'Jezi' }];
  const p = splitByClipWords('Bonjou Lepolo, kijan ou ye? Lepolo!', dict);
  assert.deepEqual(p.map((x) => (x.clip ? '[' + x.matched + ']' : x.text)), ['Bonjou ', '[Lepolo]', ', kijan ou ye? ', '[Lepolo]', '!']);
  assert.deepEqual(splitByClipWords('Bondye Jezi', dict), [{ text: 'Bondye Jezi' }]);
  assert.equal(splitByClipWords('Lepolos', dict).some((x) => x.clip), false, 'mots entiers seulement');
});

// ---------- Mes mots ----------
test('Mes mots : 3 phrases contenant le mot, identifiants stables, éléments du Studio', () => {
  for (const lang of ['ht', 'fr']) {
    const s = makeSentences('Lepolo', lang);
    assert.equal(s.length, 3); assert.equal(new Set(s).size, 3); assert.ok(s.every((x) => x.includes('Lepolo')));
  }
  let list = []; let r = upsertWord(list, 'ht', 'Lepolo', 1); list = r.list;
  assert.equal(r.entry.id, 'mw0001'); assert.deepEqual(r.entry.sentences.map((s) => s.id), ['mw0001a', 'mw0001b', 'mw0001c']);
  r = upsertWord(list, 'ht', 'lepolo'); assert.equal(r.isNew, false); assert.equal(r.list.length, 1);
  r = upsertWord(list, 'ht', 'Bondye'); assert.equal(r.entry.id, 'mw0002'); list = r.list;
  assert.equal(upsertWord([], 'fr', 'bonjour').entry.id, 'fmw0001');
  const items = studioItems(list);
  assert.equal(items.length, 8); assert.ok(items.every((x) => x.cat === MYWORDS_CAT)); assert.equal(items[0].text, 'Lepolo');
  assert.equal(mergeWords(list, [list[0], { id: 'mw0009', word: 'Nouvo', sentences: [{ id: 'mw0009a', text: 'x' }] }, { bad: 1 }]).length, 3);
});

// ---------- dictionnaire ----------
test('dictionnaire : nouvelles options, import nettoyé, fusion sans écrasement', () => {
  assert.deepEqual(cleanEntry({ from: 'a', to: 'b', clip: 'mw0001', useVoice: true, zzz: 1 }), { from: 'a', to: 'b', clip: 'mw0001', useVoice: true });
  assert.deepEqual(cleanEntry({ from: 'a', to: 'b' }), { from: 'a', to: 'b' });
  assert.deepEqual(cleanEntry({ from: 'a', to: 'b', clip: '../../x', useVoice: true }), { from: 'a', to: 'b' });
  assert.equal(cleanEntry({ from: 1 }), null);
  const m = mergeDictEntries([{ from: 'Lepolo', to: 'lepolo' }, { from: 'Jezi', to: 'jezi', clip: 'mw0003', useVoice: false }], [{ from: 'lepolo', to: 'XX', clip: 'mw0001', useVoice: true }, { from: 'Jezi', to: 'YY', clip: 'mw0009', useVoice: true }, { from: 'Nouvo', to: 'nouvo' }]);
  assert.deepEqual(m, [{ from: 'Lepolo', to: 'lepolo', clip: 'mw0001', useVoice: true }, { from: 'Jezi', to: 'jezi', clip: 'mw0003', useVoice: false }, { from: 'Nouvo', to: 'nouvo' }]);
});
test('enregistrement : 22 050 Hz, silences coupés', () => {
  const sr = 48000, n = sr * 2, raw = new Float32Array(n);
  for (let i = sr * 0.6; i < sr * 1.2; i++) raw[i] = 0.3 * Math.sin(i / 7);
  const p = prepareRecording(raw, sr, 1);
  assert.ok(p.samples.length / 22050 < 1.0 && p.samples.length / 22050 > 0.6, 'durée ' + p.samples.length / 22050);
  assert.ok(p.trimmed.trimmedStart > 0.3);
});
test('textes de l\'interface : créole + français pour toutes les clés « th.* »', () => {
  const ks = keys().filter((k) => k.startsWith('th.') || k === 'gen.clips');
  assert.ok(ks.length >= 20);
  for (const k of ks) assert.ok(has(k), k);
});

// ---------- aucune voix installée : encadré + téléchargement de la voix recommandée ----------
const V = (id, lang, installed) => ({ id, lang, installed, size: 1 });
test('voix : choix de la voix installée, sinon voix recommandée (créole : base ; français : siwis medium)', () => {
  const list = [V('base', 'ht', false), V('cat:fr_FR-siwis-medium', 'fr', false), V('cat:fr_FR-tom-medium', 'fr', true), V('v_x', 'ht', true)];
  assert.equal(pickVoice(list, 'fr').id, 'cat:fr_FR-tom-medium');
  assert.equal(pickVoice(list, 'ht').id, 'v_x');
  assert.equal(pickVoice(list, 'fr', { voices: { fr: 'cat:fr_FR-tom-medium' } }).id, 'cat:fr_FR-tom-medium');
  assert.equal(pickVoice(list, 'fr', { voices: { fr: 'absente' } }).id, 'cat:fr_FR-tom-medium', 'préférence introuvable : repli');
  const none = [V('base', 'ht', false), V('cat:fr_FR-siwis-medium', 'fr', false), V('cat:fr_FR-tom-medium', 'fr', false)];
  assert.equal(voiceStatus(none, 'ht').voice, undefined);
  assert.equal(voiceStatus(none, 'ht').missing.id, 'base');
  assert.equal(voiceStatus(none, 'fr').missing.id, 'cat:fr_FR-siwis-medium');
  assert.equal(RECOMMENDED.fr.catalogId, 'fr_FR-siwis-medium');
  assert.ok(voiceStatus(list, 'fr').voice && !voiceStatus(list, 'fr').missing);
  assert.equal(voiceStatus([], 'fr').missing, null);
});
test('voix recommandée française : présente dans le catalogue figé', () => {
  const cat = JSON.parse(readFileSync(new URL('../src/data/voices-catalog.json', import.meta.url), 'utf8'));
  assert.ok(cat.voices.some((v) => v.id === RECOMMENDED.fr.catalogId));
});
test('encadré « aucune voix » : textes créole + français', () => {
  for (const k of ['th.novoice', 'th.wifi', 'gen.setup.btn']) assert.ok(has(k), k);
});

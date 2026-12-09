// Ponctuation, pauses, vitesse et taux d'échantillonnage : parité avec les outils OFFICIELS (fixtures figés) + chaîne complète.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { phonemizeBatch } from '../src/lib/espeak.js';
import { phonemesToIds, splitPhonemeSentences, creoleToPhonemes, creoleToPiperIds } from '../src/lib/g2p.js';
import { normalizeFrench } from '../src/lib/normalize_fr.js';
import { normalizeText, splitSentences } from '../src/lib/normalize.js';
import { buildSegments, splitClauses, PUNCT_DEFAULT, SENTENCE_PAUSE_DEFAULT } from '../src/lib/plan.js';
import { scalesFor, voiceBase, MMS_BASE, defaultSpeed, EXPR_DEFAULT } from '../src/lib/scales.js';
import { mmsIds, parseTokens } from '../src/lib/mms.js';
import { encodeWav, floatToInt16, decodeWav, concatFloat } from '../src/lib/wav.js';

const require = createRequire(import.meta.url);
const J = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const base = new URL('../node_modules/@diffusionstudio/piper-wasm/build/', import.meta.url);
const path = (u) => u.pathname.replace(/^\/([A-Za-z]:)/, '$1');
const create = require(path(new URL('piper_phonemize.js', base)));
const locate = (f) => path(new URL(f, base));

// ---------- 1. FRANÇAIS : mêmes phonèmes ET mêmes ids que Piper officiel (piper-tts / piper1-gpl) ----------
const FR = J('./fr_parity.json');

test('fixture FR : 40 phrases, normalisation de l\'app inchangée', () => {
  assert.equal(FR.inputs.length, 40);
  for (const it of FR.inputs) assert.equal(normalizeFrench(it.raw), it.norm, 'normalisation modifiée : ' + it.raw);
  const all = FR.inputs.map((i) => i.raw).join(' ');
  for (const sign of ['?', '!', ',', ';', ':', '…', '«', '»', '—', '-']) assert.ok(all.includes(sign), 'signe absent du jeu : ' + sign);
  assert.ok(/\d/.test(all));
});

// Le fixture vient de piper1-gpl (espeak-ng 1.52). Le phonémiseur WASM de l'app est piper-phonemize (espeak-ng antérieur,
// celui avec lequel les voix Piper ont été entraînées) : seul écart connu = le glide palatal « ʲ » que le nouvel espeak ajoute
// dans quelques liaisons (« qui est », « il y a »…). Tout le reste (phonèmes, ponctuation, ids) doit être IDENTIQUE.
// La parité EXACTE avec piper-phonemize est vérifiée en CI (tests/test_phonemize_official.py).
const noGlide = (a) => a.filter((p) => p !== 'ʲ');

test('FR : phonèmes et ids IDENTIQUES à Piper officiel, ponctuation comprise (siwis, tom ; 123 textes)', async () => {
  const texts = FR.reference.map((r) => r.text);
  const ph = await phonemizeBatch(create, texts, 'fr', locate);
  let n = 0, glides = 0;
  FR.reference.forEach((ref, i) => {
    for (const [vid, official] of Object.entries(ref.voices)) {
      const cfg = FR.configs[vid];
      const sents = splitPhonemeSentences(ph[i]);
      assert.equal(sents.length, official.length, `nombre de phrases espeak « ${ref.text} »`);
      sents.forEach((s, k) => {
        const off = official[k].phonemes;
        if (off.includes('ʲ')) glides++;
        assert.deepEqual(s, noGlide(off), `phonèmes [${vid}] « ${ref.text} »`);
        assert.deepEqual(phonemesToIds(s, cfg.phoneme_id_map, cfg.vowel_clusters, { bosPad: true }), phonemesToIds(noGlide(off), cfg.phoneme_id_map, cfg.vowel_clusters, { bosPad: true }), `ids [${vid}] « ${ref.text} »`);
        if (!off.includes('ʲ')) assert.deepEqual(phonemesToIds(s, cfg.phoneme_id_map, cfg.vowel_clusters, { bosPad: true }), official[k].ids, `ids officiels [${vid}] « ${ref.text} »`);
        n++;
      });
    }
  });
  assert.ok(n >= 240, 'nombre de comparaisons : ' + n);
  assert.ok(glides <= 14, 'écarts « ʲ » : ' + glides);
});

test('FR : le signe final de chaque phrase est conservé jusqu\'aux phonèmes', async () => {
  const sents = FR.inputs.flatMap((i) => i.sentences);
  const ph = await phonemizeBatch(create, sents, 'fr', locate);
  sents.forEach((s, i) => {
    const m = s.replace(/["')\]»”’\s]+$/u, '').slice(-1);
    if ('?!.'.includes(m) && !/(\.\.\.|…)[\s»”’"')\]]*$/.test(s)) assert.ok(s.replace(/["')\]»”’\s]+$/u, '').match(/[.!?]+$/)[0].includes(ph[i].at(-1)), `signe final perdu : « ${s} » -> ${ph[i].at(-1)}`);   // « ... » : espeak (officiel aussi) ne produit aucun phonème
    if (m === '?') assert.ok(ph[i].includes('?'));
  });
  // virgules, point-virgule, deux-points : présents dans les phonèmes (ids de ponctuation 8, 12, 11 chez Piper)
  const p = (await phonemizeBatch(create, ['Il arrive demain ; nous verrons : pas de souci, merci.'], 'fr', locate))[0].join('');
  assert.ok(p.includes(';') && p.includes(':') && p.includes(','), p);
});

// ---------- 2. CRÉOLE : MMS (tokenizer officiel) et phonémiseur maison ----------
const HT = J('./ht_parity.json');
const tokens = parseTokens(readFileSync(new URL('../public/mms-hat-tokens.txt', import.meta.url), 'utf8'));
const idmap = J('./fr_idmap.json');

test('fixture HT : normalisation créole inchangée', () => {
  assert.equal(HT.inputs.length, 40);
  for (const it of HT.inputs) assert.equal(normalizeText(it.raw), it.norm, it.raw);
});

test('MMS : ids IDENTIQUES au VitsTokenizer officiel (la ponctuation est hors vocabulaire donc supprimée)', () => {
  for (const r of HT.reference) assert.deepEqual(mmsIds(r.text, tokens), r.mms_ids, r.text);
  for (const c of ['?', '!', ';', '«', '»', '…', ',', '.']) assert.equal(tokens.has(c), false, 'MMS ne connaît pas « ' + c + ' »');
});

test('phonémiseur créole maison : phonèmes et ids identiques à training/ht_g2p.py, ponctuation comprise', () => {
  for (const r of HT.reference) {
    assert.equal(creoleToPhonemes(r.text).join(''), r.g2p_ph, r.text);
    assert.deepEqual(creoleToPiperIds(r.text, idmap), r.g2p_ids, r.text);
  }
  const ph = creoleToPhonemes('Kijan ou ye ? Mwen byen, mèsi ; ale : vini !');
  for (const c of ['?', ',', ';', ':', '!']) assert.ok(ph.includes(c), 'signe perdu : ' + c);
});

// ---------- 3. Chaîne texte -> phrases -> propositions : rien n'est perdu, le signe final reste attaché ----------
for (const [name, set] of [['FR', FR.inputs], ['HT', HT.inputs]]) {
  test(`${name} : découpage phrases/propositions sans perte et signe final conservé`, () => {
    for (const it of set) {
      const segs = buildSegments(it.norm);
      const flat = (a) => a.join(' ').replace(/\s+/g, ' ').trim();
      assert.equal(flat(segs.map((s) => s.text)), flat(it.sentences), 'texte perdu ou modifié : ' + it.raw);
      for (const sent of it.sentences) {
        const mine = segs.filter((s) => sent.includes(s.text));
        assert.ok(mine.length >= 1);
        const last = mine.at(-1).text, sig = sent.replace(/["')\]»”’\s]+$/u, '').slice(-1);
        assert.equal(last.replace(/["')\]»”’\s]+$/u, '').slice(-1), sig, 'signe final perdu : ' + sent);
      }
    }
  });
}

test('point-virgule et deux-points conservés par la normalisation française', () => {
  const n = normalizeFrench('Il pleut ; prenez un parapluie : vite, vite…');
  assert.ok(n.includes(';') && n.includes(':') && n.includes(','), n);
});

test('« Quoi ? » : le guillemet fermant reste avec sa phrase', () => {
  assert.deepEqual(splitSentences('Il a dit : « Quoi ? » et elle a ri.'), ['Il a dit : « Quoi ? »', 'et elle a ri.']);
});

// ---------- 4. Pauses ----------
test('pauses : virgule 0,15 ; ; et : 0,25 ; … 0,4 ; paragraphe 0,8 ; fin de phrase = réglage', () => {
  assert.deepEqual(PUNCT_DEFAULT, { comma: 0.15, semi: 0.25, ellipsis: 0.4, para: 0.8 });
  const segs = buildSegments('Oui, bien sûr ; ensuite : voilà. Fin !\nAutre paragraphe.');
  const got = segs.map((s) => [s.text, s.pauseAfter]);
  assert.deepEqual(got, [['Oui,', 0.15], ['bien sûr ;', 0.25], ['ensuite :', 0.25], ['voilà.', SENTENCE_PAUSE_DEFAULT], ['Fin !', 0.8], ['Autre paragraphe.', 0]]);
  const e = buildSegments('Et vous... Peut-être.');
  assert.equal(e[0].pauseAfter, 0.4);
});

test('pauses de ponctuation à 0 : ancien comportement (une phrase = un segment)', () => {
  const segs = buildSegments('Oui, bien sûr ; voilà. Fin !', { punct: { comma: 0, semi: 0, ellipsis: 0, para: 0 } });
  assert.deepEqual(segs.map((s) => s.text), ['Oui, bien sûr ; voilà.', 'Fin !']);
});

test('réglages personnalisés de pause pris en compte', () => {
  const s = buildSegments('A, b. C', { sentencePause: 1, punct: { comma: 0.3 } });
  assert.equal(s[0].pauseAfter, 0.3); assert.equal(s[1].pauseAfter, 1);
  assert.deepEqual(splitClauses('un, deux ; trois'), ['un,', 'deux ;', 'trois']);
});

// ---------- 5. Vitesse et expressivité ----------
test('vitesse ×1,00 = length_scale d\'origine de la voix ; ×0,90 = plus lent', () => {
  for (const cfg of [{ noise_scale: 0.5, length_scale: 1, noise_w: 0.333 }, { noise_scale: 0.667, length_scale: 1, noise_w: 0.8 }, { noise_scale: 0.4, length_scale: 1.2, noise_w: 0.6 }]) {
    const b = voiceBase({ inference: cfg });
    const s1 = scalesFor(b, 1, EXPR_DEFAULT);
    assert.equal(s1.length, cfg.length_scale); assert.equal(s1.noise, cfg.noise_scale); assert.equal(s1.noiseW, cfg.noise_w);
    const s9 = scalesFor(b, 0.9, EXPR_DEFAULT);
    assert.ok(Math.abs(s9.length - cfg.length_scale / 0.9) < 1e-12 && s9.length > cfg.length_scale);
    assert.ok(scalesFor(b, 1.5).length < cfg.length_scale);
  }
  const m = scalesFor(MMS_BASE, 1, EXPR_DEFAULT);
  assert.deepEqual([m.noise, m.length, m.noiseW], [0.667, 1, 0.8]);
});

test('expressivité : 50 % = valeurs de la voix ; plus haut = plus de bruit', () => {
  const b = voiceBase({ inference: { noise_scale: 0.5, length_scale: 1, noise_w: 0.333 } });
  assert.ok(scalesFor(b, 1, 1).noise > scalesFor(b, 1, 0.5).noise && scalesFor(b, 1, 0).noise < scalesFor(b, 1, 0.5).noise);
});

test('vitesses par défaut : français ×0,90, créole ×1,00', () => { assert.equal(defaultSpeed('fr'), 0.9); assert.equal(defaultSpeed('ht'), 1); });

test('ids espeak : BOS + PAD au début, comme Piper officiel (et créole maison inchangé)', () => {
  const m = { '^': [1], '_': [0], '$': [2], a: [5] };
  assert.deepEqual(phonemesToIds(['a'], m, [], { bosPad: true }), [1, 0, 5, 0, 2]);
  assert.deepEqual(phonemesToIds(['a'], m), [1, 5, 0, 2]);
});

// ---------- 6. Taux d'échantillonnage : lecture, WAV, MP3, historique ----------
// Faux AudioContext (comme celui d'un téléphone : sa fréquence propre ne doit PAS intervenir) + encodeur MP3 de l'app
const AUDIO = { created: null };
const WIN = {
  lamejs: (await import('./lame_node.mjs')).default,
  AudioContext: class { constructor() { this.state = 'running'; this.sampleRate = 48000; } createBuffer(ch, len, rate) { AUDIO.created = { ch, len, rate }; return { copyToChannel() {}, duration: len / rate }; } createBufferSource() { return { connect() {}, start() {}, stop() {} }; } get destination() { return {}; } },
};
const CATALOG = J('../src/data/voices-catalog.json');
const RATES = [...CATALOG.voices.map((v) => [v.id, v.sample_rate]), ['créole MMS', 16000]];

test('catalogue : chaque voix a un taux d\'échantillonnage valide', () => {
  assert.equal(CATALOG.voices.length, 6);
  for (const [id, sr] of RATES) assert.ok([16000, 22050, 24000, 44100, 48000].includes(sr), id + ' ' + sr);
  assert.equal(CATALOG.voices.find((v) => v.id === 'fr_FR-tom-medium').sample_rate, 44100);
});

function mp3Duration(buf, sr) {
  // compte les trames MPEG : MPEG-1 (>= 32 kHz) = 1152 échantillons/trame, MPEG-2 LSF (16/22,05/24 kHz) = 576
  const b = new Uint8Array(buf); let frames = 0, i = 0, spf = 0;
  const br1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], br2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const sr1 = [44100, 48000, 32000], sr2 = [22050, 24000, 16000];
  while (i + 4 <= b.length) {
    if (b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0) {
      const mpeg1 = ((b[i + 1] >> 3) & 3) === 3, bi = b[i + 2] >> 4, si = (b[i + 2] >> 2) & 3, pad = (b[i + 2] >> 1) & 1;
      const rate = (mpeg1 ? sr1 : sr2)[si], kbps = (mpeg1 ? br1 : br2)[bi];
      if (!rate || !kbps) { i++; continue; }
      spf = mpeg1 ? 1152 : 576;
      assert.equal(rate, sr, 'taux MP3');
      const len = Math.floor((spf / 8) * kbps * 1000 / rate) + pad;
      frames++; i += len;
    } else i++;
  }
  return (frames * spf) / sr;
}

for (const [id, sr] of RATES) {
  test(`durée = échantillons / taux — lecture, WAV, MP3, historique [${id} @ ${sr} Hz]`, async () => {
    globalThis.window = WIN;
    try {
    const seconds = 3.2, n = Math.round(seconds * sr);
    const samples = Float32Array.from({ length: n }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / sr));
    // WAV exporté
    const wav = encodeWav(floatToInt16(samples), sr);
    const dv = new DataView(wav.buffer);
    assert.equal(dv.getUint32(24, true), sr, 'taux dans l\'en-tête WAV');
    assert.equal(dv.getUint32(28, true), sr * 2, 'octets par seconde');
    const data = dv.getUint32(40, true);
    assert.equal(data / 2 / sr, n / sr, 'durée WAV');
    // historique : relecture du WAV enregistré
    const back = decodeWav(wav);
    assert.equal(back.sampleRate, sr); assert.equal(back.samples.length / back.sampleRate, n / sr);
    // lecture : AudioBuffer créé avec le taux de la voix (et non celui de la carte son)
    const { playSamples } = await import('../src/audio.js');
    await playSamples(samples, sr);
    const created = AUDIO.created;
    assert.deepEqual(created, { ch: 1, len: n, rate: sr });
    assert.equal(created.len / created.rate, n / sr, 'durée lue');
    // MP3
    const { toMp3Blob } = await import('../src/audio.js');
    const blob = await toMp3Blob(samples, sr);
    const d = mp3Duration(await blob.arrayBuffer(), sr);
    assert.ok(Math.abs(d - seconds) < 0.1, `durée MP3 ${d} ≠ ${seconds}`);
    } finally { delete globalThis.window; }
  });
}

test('concaténation avec pauses : durée = (échantillons + silences) / taux', () => {
  const sr = 22050, a = new Float32Array(sr), gap = new Float32Array(Math.round(0.15 * sr));
  const out = concatFloat([a, gap, a, gap, a]);
  assert.ok(Math.abs(out.length / sr - (3 + 2 * 0.15)) < 2 / sr);
});

// ---------- 7. Montée des questions ----------
import { raiseTail, questionRise, isQuestion, QUESTION_RISE_ST } from '../src/lib/intonation.js';

test('questions : détection du « ? » final (guillemets compris) et montée de la fin seulement', () => {
  assert.ok(isQuestion('Comment allez-vous ?') && isQuestion('Il a dit : « Quoi ? »') && isQuestion('Vraiment ? '));
  assert.ok(!isQuestion('Bonjour !') && !isQuestion('Quoi ?!') && !isQuestion('Oui, bien sûr.') && !isQuestion('Pourquoi ? Parce que.'));
  const sr = 22050, n = sr, a = Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * i) / sr));
  const r = questionRise(a, sr);
  assert.ok(r.length < a.length && r.length > a.length * 0.9, 'la fin raccourcit un peu seulement');
  const cut = a.length - Math.round(0.32 * sr) - 10;
  assert.deepEqual(r.subarray(0, cut), a.subarray(0, cut), 'le début de la phrase n\'est pas modifié');
  assert.ok(r.every((x) => Math.abs(x) <= 0.5001));
  assert.equal(raiseTail(a, sr, 0), a); assert.ok(QUESTION_RISE_ST > 0);
});

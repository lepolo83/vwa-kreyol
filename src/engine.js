// Moteur de synthèse vocale 100 % local : MMS-TTS créole haïtien (VITS/ONNX) + voix Piper importées.
import { dbGet, dbSet, dbDel, dbEntries } from './db.js';
import { creoleToPiperIds, phonemesToIds, splitPhonemeSentences } from './lib/g2p.js';
import { normalizeText } from './lib/normalize.js';
import { normalizeFrench } from './lib/normalize_fr.js';
import { espeakPhonemes } from './phonemize.js';
import { applyDictionary } from './lib/pronounce.js';
import { concatFloat, normalizePeak, decodeWav } from './lib/wav.js';
import { insertClip, splitByClipWords } from './lib/clip.js';
import { baseUrl } from './lib/util.js';
import { mmsIds, parseTokens as parseTokenText } from './lib/mms.js';
import { buildSegments, SENTENCE_PAUSE_DEFAULT } from './lib/plan.js';
import { questionRise, isQuestion } from './lib/intonation.js';
import { scalesFor, MMS_BASE, EXPR_DEFAULT } from './lib/scales.js';

export const MODEL_CACHE = 'vwa-models-v1';
export const BASE_MODEL = {
  id: 'base',
  name: 'Vwa debaz (Meta MMS)',
  url: () => baseUrl('models/mms-hat.onnx'),
  tokensUrl: () => baseUrl('mms-hat-tokens.txt'),
  sampleRate: 16000,
  size: 114012420,
};

let ort = null;
async function loadOrt() {
  if (ort) return ort;
  ort = await import('onnxruntime-web/wasm');
  ort.env.wasm.wasmPaths = baseUrl('ort/');
  ort.env.wasm.numThreads = 1; // pas d'isolation cross-origin sur GitHub Pages : mono-thread
  ort.env.wasm.proxy = false;
  return ort;
}

// ---------- modèle de base : téléchargement unique + cache ----------
export async function isBaseModelInstalled() {
  try {
    const c = await caches.open(MODEL_CACHE);
    return !!(await c.match(BASE_MODEL.url()));
  } catch { return false; }
}

export async function downloadBaseModel(onProgress, signal) {
  const url = BASE_MODEL.url();
  const resp = await fetch(url, { signal });
  if (!resp.ok) throw new Error(`Téléchargement impossible (${resp.status})`);
  const total = +resp.headers.get('content-length') || BASE_MODEL.size;
  const reader = resp.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    onProgress?.(got, total);
  }
  if (got < 1e6) throw new Error('Fichier du modèle incomplet');
  const blob = new Blob(chunks, { type: 'application/octet-stream' });
  const c = await caches.open(MODEL_CACHE);
  await c.put(url, new Response(blob, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(blob.size) } }));
  onProgress?.(total, total);
}

export async function removeBaseModel() {
  const c = await caches.open(MODEL_CACHE);
  await c.delete(BASE_MODEL.url());
  sessions.delete('base');
}

// ---------- voix personnalisées (IndexedDB) ----------
export async function listCustomVoices() {
  const entries = await dbEntries('voices');
  return entries.filter(([id]) => !id.startsWith('cat:')).map(([id, v]) => ({ id, lang: v.lang || 'ht', name: v.name, sampleRate: v.config?.audio?.sample_rate || 22050, size: v.onnx?.size || 0, added: v.added }));
}

export async function importCustomVoice(name, onnxFile, jsonFile, lang) {
  if (!onnxFile || !jsonFile) throw new Error('Il faut les deux fichiers : .onnx ET .onnx.json');
  const config = JSON.parse(await jsonFile.text());
  if (!config.phoneme_id_map) throw new Error('Le fichier .onnx.json ne contient pas phoneme_id_map');
  const id = 'v_' + Date.now().toString(36);
  const buf = await onnxFile.arrayBuffer();
  // vérification : le modèle doit se charger
  const o = await loadOrt();
  const s = await o.InferenceSession.create(buf.slice(0), { executionProviders: ['wasm'] });
  const inputs = s.inputNames;
  if (!inputs.includes('input')) throw new Error('Ce modèle ne ressemble pas à une voix Piper (entrée « input » absente).');
  const marker = config.vwa_kreyol || {};
  const l = lang || marker.lang || (config.espeak?.voice?.startsWith('fr') && marker.g2p !== 'ht-v1' ? 'fr' : 'ht');
  const phonemizer = l === 'fr' ? 'espeak' : 'ht-rules';
  await dbSet('voices', id, { name: name || onnxFile.name.replace(/\.onnx$/, ''), lang: l, kind: 'custom', phonemizer, onnx: new Blob([buf]), config, added: Date.now() });
  return id;
}

export async function removeCustomVoice(id) { await dbDel('voices', id); sessions.delete(id); }
export function dropSession(id) { sessions.delete(id); }

// ---------- sessions ----------
const sessions = new Map();
let baseTokens = null;

async function parseTokens() {
  if (baseTokens) return baseTokens;
  const map = parseTokenText(await (await fetch(BASE_MODEL.tokensUrl())).text());
  baseTokens = map;
  return map;
}

export async function getSession(voiceId) {
  if (sessions.has(voiceId)) return sessions.get(voiceId);
  const o = await loadOrt();
  let entry;
  if (voiceId === 'base') {
    const c = await caches.open(MODEL_CACHE);
    const r = await c.match(BASE_MODEL.url());
    if (!r) throw new Error('MODEL_MISSING');
    const buf = await r.arrayBuffer();
    const session = await o.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    entry = { kind: 'mms', lang: 'ht', session, tokens: await parseTokens(), sampleRate: BASE_MODEL.sampleRate };
  } else {
    const v = await dbGet('voices', voiceId);
    if (!v) throw new Error('Voix introuvable');
    const session = await o.InferenceSession.create(await v.onnx.arrayBuffer(), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    const inf = v.config.inference || {};
    const lang = v.lang || 'ht';
    entry = { kind: 'piper', lang, phonemizer: v.phonemizer || (lang === 'fr' ? 'espeak' : 'ht-rules'), espeak: v.config.espeak?.voice || 'fr', session, config: v.config,
      sampleRate: v.config.audio?.sample_rate || 22050, speakers: v.config.num_speakers || 1,
      defaults: { noise: inf.noise_scale ?? 0.667, length: inf.length_scale ?? 1, noiseW: inf.noise_w ?? 0.8 } };
  }
  sessions.set(voiceId, entry);
  return entry;
}

const i64 = (arr) => BigInt64Array.from(arr.map((x) => BigInt(x)));

const clampAudio = (data) => {
  const f = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) { const x = data[i]; f[i] = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0; }
  return f;
};

// Réglages effectifs d'une voix (valeurs du .onnx.json par défaut ; voir lib/scales.js)
export const voiceScales = (v, speed, expressivity) => scalesFor(v.kind === 'mms' ? MMS_BASE : v.defaults, speed, expressivity);

// Exécute le modèle sur UNE liste d'ids -> Float32Array
async function runIds(v, ids, sc, speaker) {
  const o = await loadOrt();
  let out;
  if (v.kind === 'mms') {
    const feeds = {
      x: new o.Tensor('int64', i64(ids), [1, ids.length]),
      x_length: new o.Tensor('int64', i64([ids.length]), [1]),
      noise_scale: new o.Tensor('float32', Float32Array.of(sc.noise), [1]),
      length_scale: new o.Tensor('float32', Float32Array.of(sc.length), [1]),
      noise_scale_w: new o.Tensor('float32', Float32Array.of(sc.noiseW), [1]),
    };
    // tolère de petites variantes de noms d'entrées
    for (const name of Object.keys(feeds)) if (!v.session.inputNames.includes(name)) delete feeds[name];
    out = (await v.session.run(feeds))[v.session.outputNames[0]];
  } else {
    const feeds = {
      input: new o.Tensor('int64', i64(ids), [1, ids.length]),
      input_lengths: new o.Tensor('int64', i64([ids.length]), [1]),
      scales: new o.Tensor('float32', Float32Array.of(sc.noise, sc.length, sc.noiseW), [3]),
    };
    if (v.session.inputNames.includes('sid')) feeds.sid = new o.Tensor('int64', i64([Math.max(0, Math.min(speaker, v.speakers - 1))]), [1]);
    for (const name of Object.keys(feeds)) if (!v.session.inputNames.includes(name)) delete feeds[name];
    out = (await v.session.run(feeds))[v.session.outputNames[0]];
  }
  return clampAudio(out.data);
}

// Ids d'un texte pour une voix : liste de listes (une par phrase espeak, comme Piper officiel).
export function idsFor(v, text, phonemes = null) {
  if (v.kind === 'mms') { const ids = mmsIds(text, v.tokens); return ids.length < 3 ? [] : [ids]; }
  if (v.phonemizer === 'espeak') {
    const cl = v.config.vowel_clusters || [];
    return splitPhonemeSentences(phonemes || []).map((ph) => phonemesToIds(ph, v.config.phoneme_id_map, cl, { bosPad: true })).filter((ids) => ids.length >= 4);
  }
  const ids = creoleToPiperIds(text, v.config.phoneme_id_map);
  return ids.length < 4 ? [] : [ids];
}

// Synthétise UN segment déjà normalisé -> Float32Array (les phrases espeak internes sont enchaînées sans silence)
export async function synthSentence(voiceId, text, { speed = 1, expressivity = EXPR_DEFAULT, speaker = 0, phonemes = null } = {}) {
  const v = await getSession(voiceId);
  const ph = v.kind === 'piper' && v.phonemizer === 'espeak' ? (phonemes || (await espeakPhonemes([text], v.espeak))[0]) : null;
  const sc = voiceScales(v, speed, expressivity);
  const parts = [];
  for (const ids of idsFor(v, text, ph)) parts.push(await runIds(v, ids, sc, speaker));
  return parts.length === 1 ? parts[0] : concatFloat(parts);
}

// Pipeline complet (sans clips personnels) : dictionnaire -> normalisation (selon la langue) -> phrases / propositions -> synthèse -> pauses.
// `speed` : ×1,00 = vitesse d'origine de la voix. `expressivity` : 0,5 = valeurs d'origine de la voix.
// `pause` : entre phrases ; `punct` : { comma, semi, ellipsis, para } en secondes (voir lib/plan.js).
async function generateCore(text, { voiceId = 'base', speed = 1, expressivity = EXPR_DEFAULT, pause = SENTENCE_PAUSE_DEFAULT, punct, rise, speaker = 0, dictionary = [], onProgress, signal } = {}) {
  const v = await getSession(voiceId);
  const prepared = (v.lang === 'fr' ? normalizeFrench : normalizeText)(applyDictionary(text, dictionary));
  const segs = buildSegments(prepared, { sentencePause: pause, punct });
  if (!segs.length) throw new Error('Pa gen tèks pou li. / Aucun texte à lire.');
  const chunks = [];
  const sr = v.sampleRate;
  const useRise = rise ?? v.lang === 'fr';   // par défaut : français oui, créole non (MMS ignore la ponctuation : on ne touche pas au créole)
  // phonémisation espeak-ng en un seul lot (instances WASM par paquets de 80)
  const phon = v.kind === 'piper' && v.phonemizer === 'espeak' ? await espeakPhonemes(segs.map((s) => s.phon), v.espeak) : null;
  for (let i = 0; i < segs.length; i++) {
    if (signal?.aborted) throw new DOMException('Annulé', 'AbortError');
    onProgress?.(i, segs.length, segs[i].text);
    await new Promise((r) => setTimeout(r, 0));   // laisser respirer l'interface (WASM mono-thread)
    let audio = await synthSentence(voiceId, segs[i].phon, { speed, expressivity, speaker, phonemes: phon?.[i] });
    if (useRise && isQuestion(segs[i].text)) audio = questionRise(audio, sr);   // montée de fin de question si la voix ne monte pas assez
    chunks.push(audio);
    if (segs[i].pauseAfter > 0 && i < segs.length - 1) chunks.push(new Float32Array(Math.round(segs[i].pauseAfter * sr)));
  }
  onProgress?.(segs.length, segs.length, '');
  const sentences = []; for (const s of segs) { if (sentences[s.sent - 1] === undefined) sentences[s.sent - 1] = s.text; else sentences[s.sent - 1] += ' ' + s.text; }
  return { samples: normalizePeak(concatFloat(chunks), 0.9), sampleRate: sr, sentences, segments: segs, lang: v.lang };
}

// Pipeline complet + enregistrements personnels : les mots du dictionnaire marqués « utiliser ma voix » sont remplacés par le clip
// de l'utilisateur ; le texte avant/après est synthétisé normalement (clip rééchantillonné, même niveau RMS, fondus de 15 ms).
export async function generate(text, opts = {}) {
  const dictionary = opts.dictionary || [];
  const parts = splitByClipWords(text, dictionary);
  if (!parts.some((p) => p.clip)) return generateCore(text, opts);
  const v = await getSession(opts.voiceId || 'base');
  const sr = v.sampleRate;
  const clips = new Map();
  for (const p of parts) if (p.clip && !clips.has(p.clip.clip)) {
    const rec = await dbGet('recs', p.clip.clip);
    if (rec?.wav) { const d = decodeWav(new Uint8Array(await rec.wav.arrayBuffer())); clips.set(p.clip.clip, d); }
    else clips.set(p.clip.clip, null);                       // enregistrement absent : on retombe sur la synthèse
  }
  const live = parts.map((p) => (p.clip && !clips.get(p.clip.clip) ? { text: p.matched } : p));
  const hasText = (s) => /[\p{L}\p{N}]/u.test(s || '');
  const total = live.length;
  let acc = new Float32Array(0), sentences = [], used = 0;
  let pendingClip = null;
  const flushClip = (after) => { acc = insertClip(acc.length ? acc : null, pendingClip.samples, pendingClip.sampleRate, after, sr); pendingClip = null; };
  for (let k = 0; k < live.length; k++) {
    const p = live[k];
    if (opts.signal?.aborted) throw new DOMException('Annulé', 'AbortError');
    if (p.clip) {
      if (pendingClip) flushClip(null);
      pendingClip = clips.get(p.clip.clip); used++; sentences.push(p.matched);
      opts.onProgress?.(k + 1, total, p.matched);
      continue;
    }
    if (!hasText(p.text)) continue;
    const r = await generateCore(p.text.replace(/^[\s,;:.!?-]+/, ''), { ...opts, dictionary, onProgress: undefined });
    sentences.push(...r.sentences);
    if (pendingClip) flushClip(r.samples); else acc = acc.length ? concatFloat([acc, new Float32Array(Math.round((opts.pause ?? 0.4) * sr)), r.samples]) : r.samples;
    opts.onProgress?.(k + 1, total, p.text);
  }
  if (pendingClip) flushClip(null);
  opts.onProgress?.(total, total, '');
  return { samples: normalizePeak(acc, 0.9), sampleRate: sr, sentences, lang: v.lang, clipsUsed: used };
}

// Texte de test rapide (sans dictionnaire) pour le bouton « Tande »
export async function speakOnce(text, voiceId = 'base', opts = {}) {
  const r = await generate(text, { voiceId, ...opts });
  return r;
}

// Moteur de synthèse vocale 100 % local : MMS-TTS créole haïtien (VITS/ONNX) + voix Piper importées.
import { dbGet, dbSet, dbDel, dbEntries } from './db.js';
import { creoleToPiperIds, phonemesToIds } from './lib/g2p.js';
import { normalizeText, splitSentences } from './lib/normalize.js';
import { normalizeFrench } from './lib/normalize_fr.js';
import { espeakPhonemes } from './phonemize.js';
import { applyDictionary } from './lib/pronounce.js';
import { concatFloat, normalizePeak, decodeWav } from './lib/wav.js';
import { insertClip, splitByClipWords } from './lib/clip.js';
import { baseUrl } from './lib/util.js';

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
  const txt = await (await fetch(BASE_MODEL.tokensUrl())).text();
  const map = new Map();
  for (const line of txt.split('\n')) {
    const m = line.match(/^(.*) (\d+)\r?$/);
    if (m) map.set(m[1], +m[2]);
  }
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

function mmsIds(text, tokens) {
  const ids = [0];
  for (const ch of Array.from(text.toLowerCase().normalize('NFC'))) {
    const id = tokens.get(ch);
    if (id === undefined) continue;
    ids.push(id, 0);
  }
  return ids;
}

const i64 = (arr) => BigInt64Array.from(arr.map((x) => BigInt(x)));

// Synthétise UNE phrase déjà normalisée -> Float32Array
export async function synthSentence(voiceId, text, { speed = 1, expressivity = 0.5, speaker = 0, phonemes = null } = {}) {
  const o = await loadOrt();
  const v = await getSession(voiceId);
  const lengthScale = 1 / Math.max(0.4, speed);
  let out;
  if (v.kind === 'mms') {
    const ids = mmsIds(text, v.tokens);
    if (ids.length < 3) return new Float32Array(0);
    const feeds = {
      x: new o.Tensor('int64', i64(ids), [1, ids.length]),
      x_length: new o.Tensor('int64', i64([ids.length]), [1]),
      noise_scale: new o.Tensor('float32', Float32Array.of(0.2 + expressivity * 0.9), [1]),
      length_scale: new o.Tensor('float32', Float32Array.of(lengthScale), [1]),
      noise_scale_w: new o.Tensor('float32', Float32Array.of(0.3 + expressivity * 1.0), [1]),
    };
    // tolère de petites variantes de noms d'entrées
    for (const name of Object.keys(feeds)) if (!v.session.inputNames.includes(name)) delete feeds[name];
    const res = await v.session.run(feeds);
    out = res[v.session.outputNames[0]];
  } else {
    let ids;
    if (v.phonemizer === 'espeak') {
      const ph = phonemes || (await espeakPhonemes([text], v.espeak))[0];
      ids = phonemesToIds(ph, v.config.phoneme_id_map, v.config.vowel_clusters || []);
    } else ids = creoleToPiperIds(text, v.config.phoneme_id_map);
    if (ids.length < 4) return new Float32Array(0);
    const feeds = {
      input: new o.Tensor('int64', i64(ids), [1, ids.length]),
      input_lengths: new o.Tensor('int64', i64([ids.length]), [1]),
      scales: new o.Tensor('float32', Float32Array.of((0.2 + expressivity * 0.9) * (v.defaults.noise / 0.667), v.defaults.length * lengthScale, (0.3 + expressivity) * (v.defaults.noiseW / 0.8)), [3]),
    };
    if (v.session.inputNames.includes('sid')) feeds.sid = new o.Tensor('int64', i64([Math.max(0, Math.min(speaker, v.speakers - 1))]), [1]);
    for (const name of Object.keys(feeds)) if (!v.session.inputNames.includes(name)) delete feeds[name];
    const res = await v.session.run(feeds);
    out = res[v.session.outputNames[0]];
  }
  const data = out.data;
  // limiter au besoin (sécurité) et retirer d'éventuelles valeurs non finies
  const f = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) { const x = data[i]; f[i] = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0; }
  return f;
}

// Pipeline complet : dictionnaire -> normalisation (selon la langue de la voix) -> phrases -> synthèse -> pauses.
async function generateCore(text, { voiceId = 'base', speed = 1, expressivity = 0.5, pause = 0.4, speaker = 0, dictionary = [], onProgress, signal } = {}) {
  const v = await getSession(voiceId);
  const prepared = (v.lang === 'fr' ? normalizeFrench : normalizeText)(applyDictionary(text, dictionary));
  const sentences = splitSentences(prepared);
  if (!sentences.length) throw new Error('Pa gen tèks pou li. / Aucun texte à lire.');
  const chunks = [];
  const sr = v.sampleRate;
  const gap = new Float32Array(Math.round(pause * sr));
  // phonémisation espeak-ng en un seul lot (une seule instance WASM)
  const phon = v.kind === 'piper' && v.phonemizer === 'espeak' ? await espeakPhonemes(sentences, v.espeak) : null;
  for (let i = 0; i < sentences.length; i++) {
    if (signal?.aborted) throw new DOMException('Annulé', 'AbortError');
    onProgress?.(i, sentences.length, sentences[i]);
    await new Promise((r) => setTimeout(r, 0));   // laisser respirer l'interface (WASM mono-thread)
    const audio = await synthSentence(voiceId, sentences[i], { speed, expressivity, speaker, phonemes: phon?.[i] });
    chunks.push(audio);
    if (i < sentences.length - 1) chunks.push(gap);
  }
  onProgress?.(sentences.length, sentences.length, '');
  return { samples: normalizePeak(concatFloat(chunks), 0.9), sampleRate: sr, sentences, lang: v.lang };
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

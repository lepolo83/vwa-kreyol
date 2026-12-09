// Gestion des voix : catalogue FIGÉ (révision épinglée + SHA-256), installation unique, suppression, export/import.
// RÈGLE D'OR : une voix installée n'est JAMAIS mise à jour ni remplacée automatiquement. Aucune vérification de
// nouvelle version n'existe dans l'app. Les mises à jour de l'application ne touchent ni IndexedDB ni le cache « vwa-models ».
import catalog from './data/voices-catalog.json';
import { dbGet, dbSet, dbDel, dbEntries } from './db.js';
import { makeZip } from './lib/zip.js';
import { readZip } from './lib/zipread.js';
import { checkResponse, checkSize } from './lib/dlcheck.js';
import { collectMyData, applyMyData } from './mydata.js';
import { MODEL_CACHE, BASE_MODEL, isBaseModelInstalled, dropSession } from './engine.js';

export const CATALOG = catalog;
export const catKey = (id) => 'cat:' + id;

export const GENDER = { siwis: 'F', tom: 'M', upmc: 'F+M', mls: 'multi', gilles: 'M' };
const hfUrl = (v, file) => `https://huggingface.co/${catalog.repo}/resolve/${catalog.revision}/${v.path}/${file}`;
export const sampleUrl = (v) => `${hfUrl(v, 'samples/speaker_0.mp3')}`;

export function licenseOf(v) {
  const m = v.card.match(/License:\s*(.+)/i); const u = v.card.match(/URL:\s*(\S+)/i);
  return { name: (m?.[1] || 'voir fiche').replace(/^https?:\/\/creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)\/?/i, (x, a, b) => `CC ${a.toUpperCase()} ${b}`).trim(), url: u?.[1] || '' };
}

export const BASE_LICENSE = { name: 'CC-BY-NC 4.0 (Meta MMS) — non commercial', url: 'https://huggingface.co/facebook/mms-tts-hat' };

async function sha256Hex(buf) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function fetchWithProgress(url, onProgress, expectedSize) {
  const resp = await fetch(url);
  checkResponse(resp);
  const total = +resp.headers.get('content-length') || expectedSize;
  const reader = resp.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress?.(got, total); }
  return new Blob(chunks);
}

// Installe une voix du catalogue (une seule fois). Vérifie la taille et le SHA-256 ; en cas d'écart, RIEN n'est enregistré.
export async function installCatalogVoice(id, onProgress) {
  const v = catalog.voices.find((x) => x.id === id);
  if (!v) throw new Error('Voix inconnue');
  if (await dbGet('voices', catKey(id))) throw new Error('Voix déjà installée (figée) — supprimez-la d\'abord pour la réinstaller.');
  const [model, jsonBlob] = await Promise.all([fetchWithProgress(hfUrl(v, v.onnx), onProgress, v.size), fetchWithProgress(hfUrl(v, v.json))]);
  checkSize(model.size, v.size);
  if ((await sha256Hex(await model.arrayBuffer())) !== v.sha256) throw new Error('Empreinte SHA-256 du modèle invalide : fichier refusé.');
  const jbuf = await jsonBlob.arrayBuffer();
  if ((await sha256Hex(jbuf)) !== v.json_sha256) throw new Error('Empreinte SHA-256 de la configuration invalide : fichier refusé.');
  const config = JSON.parse(new TextDecoder().decode(jbuf));
  await dbSet('voices', catKey(id), {
    name: `${cap(v.name)} (${v.quality})`, lang: 'fr', kind: 'catalog', catalogId: id, onnx: model, config, added: Date.now(),
    sha256: v.sha256, revision: catalog.revision, phonemizer: 'espeak', frozen: true,
  });
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export async function removeVoice(id) {
  if (id === 'base') { const c = await caches.open(MODEL_CACHE); await c.delete(BASE_MODEL.url()); dropSession('base'); return; }
  await dbDel('voices', id); dropSession(id);
}

// Liste unifiée : { id, lang, name, kind: 'base'|'catalog'|'custom', installed, size, license, ... }
export async function listVoices() {
  const out = [];
  const baseOk = await isBaseModelInstalled();
  out.push({ id: 'base', lang: 'ht', name: 'Vwa debaz — Meta MMS', kind: 'base', installed: baseOk, size: BASE_MODEL.size, license: BASE_LICENSE, sampleRate: BASE_MODEL.sampleRate });
  const entries = await dbEntries('voices');
  const byKey = new Map(entries);
  for (const v of catalog.voices) {
    const rec = byKey.get(catKey(v.id));
    out.push({ id: catKey(v.id), lang: 'fr', name: `${cap(v.name)} (${v.quality})`, kind: 'catalog', installed: !!rec, size: v.size, license: licenseOf(v), cat: v, gender: GENDER[v.name], sampleRate: v.sample_rate, speakers: v.num_speakers });
  }
  for (const [k, rec] of entries) {
    if (k.startsWith('cat:')) continue;
    out.push({ id: k, lang: rec.lang || 'ht', name: rec.name, kind: 'custom', installed: true, size: rec.onnx?.size || 0, license: { name: 'Ma voix / Vwa mwen', url: '' }, sampleRate: rec.config?.audio?.sample_rate || 22050, speakers: rec.config?.num_speakers || 1 });
  }
  return out;
}

// ---------- export / import de toutes les voix installées (transfert téléphone <-> PC, sans internet) ----------
export async function exportVoices() {
  const files = []; const manifest = { app: 'com.lepolo.vwakreyol', format: 1, created: new Date().toISOString(), voices: [] };
  if (await isBaseModelInstalled()) {
    const r = await (await caches.open(MODEL_CACHE)).match(BASE_MODEL.url());
    files.push({ name: 'voices/base/model.onnx', data: new Uint8Array(await (await r.blob()).arrayBuffer()) });
    manifest.voices.push({ id: 'base', kind: 'base', lang: 'ht', name: 'base' });
  }
  for (const [k, rec] of await dbEntries('voices')) {
    const dir = 'voices/' + encodeURIComponent(k).replace(/%/g, '_');
    files.push({ name: `${dir}/model.onnx`, data: new Uint8Array(await rec.onnx.arrayBuffer()) });
    files.push({ name: `${dir}/model.onnx.json`, data: new TextEncoder().encode(JSON.stringify(rec.config)) });
    const { onnx, config, ...meta } = rec;
    manifest.voices.push({ id: k, dir, meta });
  }
  const mine = await collectMyData();          // mes mots : enregistrements, liste « Mes mots », entrées du dictionnaire
  files.push(...mine.files);
  if (!manifest.voices.length && !mine.has) throw new Error('Aucune voix installée à exporter.');
  files.unshift({ name: 'vwa-voices.json', data: new TextEncoder().encode(JSON.stringify(manifest, null, 1)) });
  return makeZip(files);
}

// Retourne { added: [...], skipped: [...] }. Une voix déjà présente n'est JAMAIS écrasée.
export async function importVoices(file, onStep) {
  const zip = await readZip(file);
  const by = new Map(zip.map((f) => [f.name, f]));
  const mf = by.get('vwa-voices.json');
  if (!mf) throw new Error('Ce fichier n\'est pas une archive de voix Vwa Kreyòl.');
  const manifest = JSON.parse(await mf.blob.text());
  if (manifest.app !== 'com.lepolo.vwakreyol') throw new Error('Archive d\'une autre application.');
  const added = [], skipped = [];
  for (const v of manifest.voices) {
    onStep?.(v.id);
    if (v.id === 'base') {
      if (await isBaseModelInstalled()) { skipped.push('base'); continue; }
      const f = by.get('voices/base/model.onnx'); if (!f) continue;
      const c = await caches.open(MODEL_CACHE);
      await c.put(BASE_MODEL.url(), new Response(f.blob, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(f.size) } }));
      added.push('base'); continue;
    }
    if (await dbGet('voices', v.id)) { skipped.push(v.id); continue; }
    const m = by.get(`${v.dir}/model.onnx`), j = by.get(`${v.dir}/model.onnx.json`);
    if (!m || !j) continue;
    const config = JSON.parse(await j.blob.text());
    const rec = { ...v.meta, onnx: new Blob([await m.blob.arrayBuffer()]), config };
    if (rec.catalogId) { // voix du catalogue : on revérifie l'empreinte
      const ref = catalog.voices.find((x) => x.id === rec.catalogId);
      if (!ref || (await sha256Hex(await rec.onnx.arrayBuffer())) !== ref.sha256) throw new Error(`Empreinte invalide pour ${v.id} : import refusé.`);
    }
    await dbSet('voices', v.id, rec); added.push(v.id);
  }
  const my = await applyMyData(by);
  return { added, skipped, clips: my.recs };
}

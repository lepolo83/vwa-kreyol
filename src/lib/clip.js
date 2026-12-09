// Insertion de l'enregistrement de l'utilisateur dans une voix de synthèse :
// rééchantillonnage au taux de la voix, même niveau RMS que la voix voisine, fondus de 15 ms.
import { resample } from './wav.js';

export const FADE_MS = 15;

// RMS des seules zones « parlées » (fenêtres de 20 ms au-dessus d'un seuil), pour ne pas être trompé par les silences.
export function speechRms(f32) {
  const win = 320;
  let sum = 0, n = 0;
  for (let i = 0; i + win <= f32.length; i += win) {
    let s = 0; for (let j = i; j < i + win; j++) s += f32[j] * f32[j];
    const r = Math.sqrt(s / win);
    if (r > 0.01) { sum += s; n += win; }
  }
  if (!n) { let s = 0; for (const x of f32) s += x * x; return Math.sqrt(s / Math.max(1, f32.length)); }
  return Math.sqrt(sum / n);
}

export function fade(f32, sr, ms = FADE_MS) {
  const out = new Float32Array(f32);
  const k = Math.min(Math.round(sr * ms / 1000), out.length >> 1);
  for (let i = 0; i < k; i++) { const g = i / k; out[i] *= g; out[out.length - 1 - i] *= g; }
  return out;
}

// Prépare le clip : taux de la voix, niveau RMS de référence, fondus. Ne dépasse jamais 0,98 de crête.
export function prepareClip(clip, clipRate, voiceRate, refRms, fadeMs = FADE_MS) {
  let c = resample(clip, clipRate, voiceRate);
  if (refRms > 0) {
    const r = speechRms(c);
    if (r > 1e-6) {
      let g = refRms / r, pk = 0;
      for (const x of c) pk = Math.max(pk, Math.abs(x));
      if (pk * g > 0.98) g = 0.98 / pk;
      c = c.map((x) => x * g);
    }
  }
  return fade(c, voiceRate, fadeMs);
}

// before / after : Float32Array (ou null) déjà au taux de la voix. Retourne before + clip + after.
export function insertClip(before, clip, clipRate, after, voiceRate, { gapMs = 60 } = {}) {
  const b = before || new Float32Array(0), a = after || new Float32Array(0);
  const ref = b.length && a.length ? Math.sqrt((speechRms(b) ** 2 + speechRms(a) ** 2) / 2) : speechRms(b.length ? b : a);
  const c = prepareClip(clip, clipRate, voiceRate, ref);
  const gap = (n) => new Float32Array(n ? Math.round(voiceRate * gapMs / 1000) : 0);
  const out = new Float32Array(b.length + gap(b.length).length + c.length + gap(a.length).length + a.length);
  let o = 0;
  out.set(b, o); o += b.length; o += gap(b.length).length;
  out.set(c, o); o += c.length; o += gap(a.length).length;
  out.set(a, o);
  return out;
}

// Découpe un texte autour des mots dont on utilise l'enregistrement. Retourne [{text}|{clip: entry, matched}].
export function splitByClipWords(text, entries) {
  const list = (entries || []).filter((e) => e.useVoice && e.clip && e.from?.trim()).sort((a, b) => b.from.length - a.from.length);
  if (!list.length) return [{ text }];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${list.map((e) => esc(e.from.trim())).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const parts = []; let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const e = list.find((x) => x.from.trim().toLowerCase() === m[1].toLowerCase());
    parts.push({ clip: e, matched: m[1] });
    last = m.index + m[1].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

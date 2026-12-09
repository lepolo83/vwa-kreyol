// Utilitaires audio : WAV 16 bits, rééchantillonnage, coupe des silences, contrôle qualité.

export function floatToInt16(f32) {
  const out = new Int16Array(f32.length);
  for (let i = 0; i < f32.length; i++) {
    const v = Math.max(-1, Math.min(1, f32[i]));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

export function encodeWav(int16, sampleRate) {
  const buf = new ArrayBuffer(44 + int16.length * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + int16.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, int16.length * 2, true);
  new Int16Array(buf, 44).set(int16);
  return new Uint8Array(buf);
}

// Lit un WAV PCM 16 bits mono/stéréo -> { samples: Float32Array (mono), sampleRate }
export function decodeWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF') throw new Error('WAV invalide');
  let p = 12, fmt = null, data = null;
  while (p + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.slice(p, p + 4));
    const sz = v.getUint32(p + 4, true);
    if (id === 'fmt ') fmt = { ch: v.getUint16(p + 10, true), sr: v.getUint32(p + 12, true), bits: v.getUint16(p + 22, true) };
    if (id === 'data') { data = [p + 8, Math.min(sz, bytes.length - p - 8)]; break; }
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error('WAV 16 bits requis');
  const n = Math.floor(data[1] / (2 * fmt.ch));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.ch; c++) sum += v.getInt16(data[0] + (i * fmt.ch + c) * 2, true);
    out[i] = sum / fmt.ch / 32768;
  }
  return { samples: out, sampleRate: fmt.sr };
}

// Rééchantillonnage linéaire avec filtre passe-bas simple si on réduit.
export function resample(f32, from, to) {
  if (from === to) return f32;
  let src = f32;
  if (to < from) { // lissage anti-repliement (moyenne glissante)
    const k = Math.max(1, Math.round(from / to));
    if (k > 1) {
      const tmp = new Float32Array(src.length);
      for (let i = 0; i < src.length; i++) {
        let s = 0, c = 0;
        for (let j = -(k >> 1); j <= (k >> 1); j++) { const x = src[i + j]; if (x !== undefined) { s += x; c++; } }
        tmp[i] = s / c;
      }
      src = tmp;
    }
  }
  const ratio = from / to;
  const n = Math.floor(src.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio, i0 = Math.floor(x), f = x - i0;
    out[i] = src[i0] * (1 - f) + (src[i0 + 1] ?? src[i0]) * f;
  }
  return out;
}

function rms(f32, a, b) {
  let s = 0;
  for (let i = a; i < b; i++) s += f32[i] * f32[i];
  return Math.sqrt(s / Math.max(1, b - a));
}

// Coupe les silences au début et à la fin (garde `keepMs` de marge). Retourne {samples, trimmedStart, trimmedEnd}
export function trimSilence(f32, sr, { thresholdDb = -45, keepMs = 120 } = {}) {
  const win = Math.round(sr * 0.01);
  const thr = Math.pow(10, thresholdDb / 20);
  let start = 0, end = f32.length;
  for (let i = 0; i + win < f32.length; i += win) { if (rms(f32, i, i + win) > thr) { start = i; break; } }
  for (let i = f32.length - win; i > 0; i -= win) { if (rms(f32, i, i + win) > thr) { end = i + win; break; } }
  const keep = Math.round(sr * keepMs / 1000);
  start = Math.max(0, start - keep); end = Math.min(f32.length, end + keep);
  if (end <= start) return { samples: f32, trimmedStart: 0, trimmedEnd: 0 };
  return { samples: f32.slice(start, end), trimmedStart: start / sr, trimmedEnd: (f32.length - end) / sr };
}

// Contrôle qualité d'un enregistrement. Retourne {duration, peakDb, noiseDb, clipping, issues[]}
export function analyzeRecording(f32, sr, words = 8) {
  const duration = f32.length / sr;
  let peak = 0, clipped = 0;
  for (let i = 0; i < f32.length; i++) { const a = Math.abs(f32[i]); if (a > peak) peak = a; if (a >= 0.985) clipped++; }
  // bruit = 10e percentile de l'énergie par fenêtres de 20 ms
  const win = Math.round(sr * 0.02), levels = [];
  for (let i = 0; i + win <= f32.length; i += win) levels.push(rms(f32, i, i + win));
  levels.sort((a, b) => a - b);
  const noise = levels.length ? levels[Math.floor(levels.length * 0.1)] : 0;
  const loud = levels.length ? levels[Math.floor(levels.length * 0.9)] : 0;
  const db = (x) => 20 * Math.log10(Math.max(x, 1e-6));
  const peakDb = db(peak), noiseDb = db(noise), loudDb = db(loud);
  const clipping = clipped > Math.max(3, f32.length * 0.0005);
  const issues = [];
  if (peak < 0.001) issues.push({ level: 'bad', code: 'silence', msg: 'Pa gen son — mikwo a pa tande w. / Aucun son détecté.' });
  else {
    if (clipping) issues.push({ level: 'bad', code: 'clip', msg: 'Son an satire (twò fò). Pale pi lwen mikwo a. / Saturation : éloignez-vous du micro.' });
    if (loudDb < -38) issues.push({ level: 'warn', code: 'low', msg: 'Vwa a twò fèb. Pwoche mikwo a yon ti kras. / Voix trop faible.' });
    if (noiseDb > -42 && loudDb - noiseDb < 22) issues.push({ level: 'bad', code: 'noise', msg: 'Twòp bri nan chanm nan. Chèche yon kote ki trankil. / Trop de bruit de fond.' });
    else if (noiseDb > -50 && loudDb - noiseDb < 28) issues.push({ level: 'warn', code: 'noise', msg: 'Gen yon ti bri an aryè. / Un peu de bruit de fond.' });
  }
  const minD = Math.max(0.8, words * 0.18), maxD = Math.max(6, words * 0.9 + 3);
  if (duration < minD) issues.push({ level: 'warn', code: 'short', msg: 'Anrejistreman an twò kout. Eske w li tout fraz la? / Enregistrement trop court.' });
  if (duration > maxD) issues.push({ level: 'warn', code: 'long', msg: 'Anrejistreman an twò long. Refè l san poz long. / Enregistrement trop long.' });
  return { duration, peakDb, noiseDb, loudDb, clipping, issues, ok: !issues.some((i) => i.level === 'bad') };
}

export function concatFloat(chunks) {
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Float32Array(n);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// Normalisation de crête : amène le pic à `target` (les voix MMS sortent très bas, pic ≈ 0,2). Ne touche pas au silence.
export function normalizePeak(f32, target = 0.9) {
  let pk = 0;
  for (let i = 0; i < f32.length; i++) { const a = Math.abs(f32[i]); if (a > pk) pk = a; }
  if (pk < 0.02) return f32;
  const g = target / pk;
  if (g <= 1.02 && g >= 0.98) return f32;
  const out = new Float32Array(f32.length);
  for (let i = 0; i < f32.length; i++) out[i] = f32[i] * g;
  return out;
}

// Traitement d'un enregistrement micro brut (code partagé par le Studio et « Montre-moi comment on dit ») :
// rééchantillonnage -> 22 050 Hz, retrait de la composante continue, contrôle qualité, coupe des silences.
export const REC_RATE = 22050;
export function prepareRecording(raw, micRate, words = 8) {
  const f = resample(raw, micRate, REC_RATE);
  let mean = 0; for (let i = 0; i < f.length; i++) mean += f[i]; mean /= Math.max(1, f.length);
  if (Math.abs(mean) > 1e-4) for (let i = 0; i < f.length; i++) f[i] -= mean;
  const q0 = analyzeRecording(f, REC_RATE, words);
  const tr = trimSilence(f, REC_RATE);
  const q = analyzeRecording(tr.samples, REC_RATE, words);
  q.issues = [...new Map([...q0.issues, ...q.issues].map((i) => [i.code, i])).values()];
  q.ok = !q.issues.some((i) => i.level === 'bad');
  return { samples: tr.samples, q, trimmed: tr };
}

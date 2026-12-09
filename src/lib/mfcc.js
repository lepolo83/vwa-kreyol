// Comparaison acoustique 100 % locale : MFCC + DTW en JavaScript pur (aucun serveur, aucune dépendance).
// Sert à CLASSER des variantes de réécriture par ressemblance avec la voix de l'utilisateur (une suggestion, pas un verdict).
import { resample, trimSilence } from './wav.js';

const SR = 16000, FRAME = 400, HOP = 160, NFFT = 512, NMEL = 26, NCEP = 13;
const hz2mel = (f) => 2595 * Math.log10(1 + f / 700);
const mel2hz = (m) => 700 * (Math.pow(10, m / 2595) - 1);

let melBank = null, hamming = null, dct = null;
function init() {
  if (melBank) return;
  hamming = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) hamming[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (FRAME - 1));
  const lo = hz2mel(60), hi = hz2mel(SR / 2 - 200);
  const pts = Array.from({ length: NMEL + 2 }, (_, i) => mel2hz(lo + (hi - lo) * i / (NMEL + 1)));
  const bins = pts.map((f) => Math.floor((NFFT + 1) * f / SR));
  melBank = [];
  for (let m = 1; m <= NMEL; m++) {
    const f = new Float32Array(NFFT / 2 + 1);
    for (let k = bins[m - 1]; k < bins[m]; k++) f[k] = (k - bins[m - 1]) / Math.max(1, bins[m] - bins[m - 1]);
    for (let k = bins[m]; k <= bins[m + 1]; k++) f[k] = (bins[m + 1] - k) / Math.max(1, bins[m + 1] - bins[m]);
    melBank.push(f);
  }
  dct = [];
  for (let i = 0; i < NCEP; i++) { const r = new Float32Array(NMEL); for (let j = 0; j < NMEL; j++) r[j] = Math.cos(Math.PI * i * (j + 0.5) / NMEL); dct.push(r); }
}

// FFT radix-2 en place
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// Retourne un tableau de vecteurs (NCEP-1 coefficients : c1..c12, normalisés moyenne/variance par coefficient -> insensible au micro et au niveau).
export function mfcc(samples, sampleRate) {
  init();
  let x = sampleRate === SR ? samples : resample(samples, sampleRate, SR);
  x = trimSilence(x, SR, { thresholdDb: -42, keepMs: 40 }).samples;
  const n = x.length;
  if (n < FRAME) return [];
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  const mels = []; let maxE = 0;
  for (let s = 0; s + FRAME <= n; s += HOP) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < FRAME; i++) re[i] = (x[s + i] - (i ? 0.97 * x[s + i - 1] : 0)) * hamming[i];
    fft(re, im);
    const pw = new Float32Array(NFFT / 2 + 1);
    for (let k = 0; k <= NFFT / 2; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
    const mel = new Float32Array(NMEL);
    for (let m = 0; m < NMEL; m++) { let e = 0; const f = melBank[m]; for (let k = 0; k < f.length; k++) e += f[k] * pw[k]; mel[m] = e; if (e > maxE) maxE = e; }
    mels.push(mel);
  }
  // plancher de bruit relatif (-45 dB sous le maximum de l'énoncé) : les images presque silencieuses ne dominent pas la comparaison
  const floor = Math.max(maxE * 3e-5, 1e-10);
  const frames = mels.map((mel) => {
    const lm = new Float32Array(NMEL); for (let j = 0; j < NMEL; j++) lm[j] = Math.log(mel[j] + floor);
    const c = new Float32Array(NCEP - 1);
    for (let i = 1; i < NCEP; i++) { let v = 0; for (let j = 0; j < NMEL; j++) v += dct[i][j] * lm[j]; c[i - 1] = v; }
    return c;
  });
  // normalisation moyenne / variance (CMVN)
  const D = NCEP - 1, T = frames.length;
  for (let d = 0; d < D; d++) {
    let m = 0; for (const f of frames) m += f[d]; m /= T;
    let v = 0; for (const f of frames) v += (f[d] - m) ** 2; v = Math.sqrt(v / T) || 1;
    for (const f of frames) f[d] = (f[d] - m) / v;
  }
  return frames;
}

// DTW (bande de Sakoe-Chiba), distance euclidienne, coût normalisé par la longueur du chemin.
export function dtw(a, b, bandRatio = 0.4) {
  const n = a.length, m = b.length;
  if (!n || !m) return Infinity;
  const band = Math.max(Math.abs(n - m) + 2, Math.round(Math.max(n, m) * bandRatio));
  const INF = 1e30;
  let prev = new Float64Array(m + 1).fill(INF), cur = new Float64Array(m + 1);
  let prevL = new Int32Array(m + 1), curL = new Int32Array(m + 1);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur.fill(INF); curL.fill(0);
    const jc = Math.round(i * m / n), j0 = Math.max(1, jc - band), j1 = Math.min(m, jc + band);
    for (let j = j0; j <= j1; j++) {
      let d = 0; const x = a[i - 1], y = b[j - 1];
      for (let k = 0; k < x.length; k++) { const t = x[k] - y[k]; d += t * t; }
      d = Math.sqrt(d);
      let best = prev[j - 1], l = prevL[j - 1];
      if (prev[j] < best) { best = prev[j]; l = prevL[j]; }
      if (cur[j - 1] < best) { best = cur[j - 1]; l = curL[j - 1]; }
      cur[j] = best + d; curL[j] = l + 1;
    }
    [prev, cur] = [cur, prev]; [prevL, curL] = [curL, prevL];
  }
  return prev[m] >= INF ? Infinity : prev[m] / Math.max(1, prevL[m]);
}

export const acousticDistance = (A, B) => dtw(A, B);

// Classe des candidats [{id, samples, sampleRate}] par ressemblance avec `ref` {samples, sampleRate}.
// Retourne [{id, distance, score (0..100, 100 = très proche)}] du plus proche au plus éloigné.
export function rankBySimilarity(ref, candidates) {
  const R = mfcc(ref.samples, ref.sampleRate);
  const rows = candidates.map((c) => ({ id: c.id, distance: dtw(R, mfcc(c.samples, c.sampleRate)) }));
  const lo = Math.min(...rows.map((r) => r.distance));
  for (const r of rows) r.score = Number.isFinite(r.distance) && r.distance > 0 ? Math.round(100 * lo / r.distance) : Number.isFinite(r.distance) ? 100 : 0;
  return rows.sort((a, b) => a.distance - b.distance);
}

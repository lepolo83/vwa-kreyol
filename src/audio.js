// Lecture, export WAV / MP3 (lamejs chargé à la demande depuis vendor/ : cache hors ligne).
import { floatToInt16, encodeWav } from './lib/wav.js';
import { baseUrl } from './lib/util.js';

let ctx;
let current = null;
export function stopPlayback() { try { current?.stop(); } catch { /* ignore */ } current = null; }

export async function playSamples(samples, sampleRate, onEnded) {
  stopPlayback();
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') await ctx.resume();
  const buf = ctx.createBuffer(1, samples.length, sampleRate);
  buf.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf; src.connect(ctx.destination);
  src.onended = () => { if (current === src) current = null; onEnded?.(); };
  src.start();
  current = src;
  return src;
}

export const toWavBlob = (samples, sr) => new Blob([encodeWav(floatToInt16(samples), sr)], { type: 'audio/wav' });

let lamePromise;
function loadLame() {
  if (window.lamejs) return Promise.resolve(window.lamejs);
  lamePromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = baseUrl('vendor/lame.min.js');
    s.onload = () => (window.lamejs ? resolve(window.lamejs) : reject(new Error('lamejs introuvable')));
    s.onerror = () => reject(new Error('Impossible de charger l\'encodeur MP3'));
    document.head.appendChild(s);
  });
  return lamePromise;
}

export async function toMp3Blob(samples, sr, kbps = 128, onProgress) {
  const lamejs = await loadLame();
  const enc = new lamejs.Mp3Encoder(1, sr, kbps);
  const pcm = floatToInt16(samples);
  const block = 1152 * 8, parts = [];
  for (let i = 0; i < pcm.length; i += block) {
    const b = enc.encodeBuffer(pcm.subarray(i, i + block));
    if (b.length) parts.push(new Uint8Array(b));
    if ((i / block) % 40 === 0) { onProgress?.(i / pcm.length); await new Promise((r) => setTimeout(r)); }
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: 'audio/mpeg' });
}

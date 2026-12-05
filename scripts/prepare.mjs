// Copie les runtimes hors ligne dans public/ : ONNX Runtime (wasm), phonémiseur espeak-ng (WASM + données) et encodeur MP3.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
const ortDist = 'node_modules/onnxruntime-web/dist';
mkdirSync('public/ort', { recursive: true });
mkdirSync('public/vendor', { recursive: true });
mkdirSync('public/phonemize', { recursive: true });
let n = 0;
for (const f of readdirSync(ortDist)) {
  // version "wasm seule" (CPU) : on évite jsep/webgpu qui pèsent lourd
  if (/^ort-wasm-simd-threaded(\.asyncify)?\.(wasm|mjs)$/.test(f)) { cpSync(`${ortDist}/${f}`, `public/ort/${f}`); n++; }
}
if (!n) throw new Error('Fichiers ort-wasm introuvables dans ' + ortDist);
cpSync('node_modules/lamejs/lame.min.js', 'public/vendor/lame.min.js');
const ph = 'node_modules/@diffusionstudio/piper-wasm/build';
for (const f of ['piper_phonemize.js', 'piper_phonemize.wasm', 'piper_phonemize.data']) cpSync(`${ph}/${f}`, `public/phonemize/${f}`);
console.log('prepare: ort files =', n, '+ phonemize (espeak-ng) + lame');

// Copie le runtime ONNX (wasm) et l'encodeur MP3 dans public/ pour un fonctionnement 100 % hors ligne.
import { cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
const ortDist = 'node_modules/onnxruntime-web/dist';
mkdirSync('public/ort', { recursive: true });
mkdirSync('public/vendor', { recursive: true });
let n = 0;
for (const f of readdirSync(ortDist)) {
  // version "wasm seule" (CPU) : on évite jsep/webgpu qui pèsent lourd
  if (/^ort-wasm-simd-threaded(\.asyncify)?\.(wasm|mjs)$/.test(f)) { cpSync(`${ortDist}/${f}`, `public/ort/${f}`); n++; }
}
if (!n) throw new Error('Fichiers ort-wasm introuvables dans ' + ortDist);
cpSync('node_modules/lamejs/lame.min.js', 'public/vendor/lame.min.js');
console.log('prepare: ort files =', n);

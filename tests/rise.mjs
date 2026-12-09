// Applique la montée de fin de question de l'app (src/lib/intonation.js) à un fichier f32 brut : node tests/rise.mjs in.f32 sr out.f32
import { readFileSync, writeFileSync } from 'node:fs';
import { questionRise } from '../src/lib/intonation.js';
const [inp, sr, out] = process.argv.slice(2);
const b = readFileSync(inp); const a = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
const r = questionRise(a, +sr);
writeFileSync(out, Buffer.from(r.buffer, r.byteOffset, r.byteLength));

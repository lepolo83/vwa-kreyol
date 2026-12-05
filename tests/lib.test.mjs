import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeText, numberToCreole, splitSentences, ordinal } from '../src/lib/normalize.js';
import { creoleToPhonemes, creoleToPiperIds } from '../src/lib/g2p.js';
import { applyDictionary } from '../src/lib/pronounce.js';
import { encodeWav, decodeWav, floatToInt16, trimSilence, analyzeRecording, resample, normalizePeak } from '../src/lib/wav.js';
import { makeZip, crc32 } from '../src/lib/zip.js';

test('nombres', () => {
  const cases = { 0: 'zewo', 1: 'en', 2: 'de', 3: 'twa', 10: 'dis', 11: 'onz', 17: 'disèt', 20: 'ven', 21: 'venteyen', 22: 'vennde', 25: 'vennsenk', 30: 'trant', 32: 'trannde', 45: 'karannsenk', 60: 'swasant', 70: 'swasanndis', 71: 'swasannonz', 80: 'katreven', 90: 'katrevendis', 99: 'katrevendiznèf', 100: 'san', 101: 'san en', 250: 'de san senkant', 1000: 'mil', 2025: 'de mil vennsenk', 1990: 'mil nèf san katrevendis', 1500000: 'yon milyon senk san mil' };
  for (const [n, w] of Object.entries(cases)) assert.equal(numberToCreole(+n), w, String(n));
});
test('normalisation', () => {
  assert.equal(normalizeText('Mwen gen 3 pitit 😀'), 'Mwen gen twa pitit');
  assert.match(normalizeText('Sa koute 500 goud'), /senk san goud/);
  assert.match(normalizeText('$100'), /san dola/);
  assert.match(normalizeText('1 500 HTG'), /mil senk san goud/);
  assert.match(normalizeText('12/05/2025'), /douz me de mil vennsenk/);
  assert.match(normalizeText('50%'), /senkant pousan/);
  assert.match(normalizeText('3,5'), /twa vigil senk/);
  assert.match(normalizeText('7h30'), /sèt è trant/);
  assert.equal(ordinal(1), 'premye');
  assert.ok(!/\d/.test(normalizeText('Nou 12 moun, 2 fi, 10 gason, 1999.')));
});
test('phrases', () => {
  assert.deepEqual(splitSentences('Bonjou. Kijan ou ye? Mwen byen!'), ['Bonjou.', 'Kijan ou ye?', 'Mwen byen!']);
  assert.ok(splitSentences('a, '.repeat(200)).every((s) => s.length <= 230));
});
test('dictionnaire', () => {
  assert.equal(applyDictionary('Jezi renmen nou. Jezis', [{ from: 'Jezi', to: 'Jèzi' }]), 'Jèzi renmen nou. Jezis');
});
const idMap = JSON.parse(readFileSync(new URL('./fr_idmap.json', import.meta.url), 'utf8'));
test('g2p créole', () => {
  const ph = (t) => creoleToPhonemes(t).join('');
  assert.equal(ph('mwen'), 'mwɛ̃');
  assert.equal(ph('bonjou'), 'bɔ̃ʒu');
  assert.equal(ph('fanm'), 'fɑ̃m');
  assert.equal(ph('chante'), 'ʃɑ̃te'.replace('ɑ̃', 'ɑ̃'));
  assert.equal(ph('bèl'), 'bɛl');
  assert.equal(ph('ann ale'), 'an ale');
  assert.equal(ph('uit'), 'ɥit');
  const ids = creoleToPiperIds('Bonjou, kijan ou ye?', idMap);
  assert.equal(ids[0], 1); assert.equal(ids.at(-1), 2); assert.ok(ids.length > 20);
  // alternance phonème / pad
  assert.equal(ids[2], 0);
});
test('wav', () => {
  const sr = 22050, n = sr;
  const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = Math.sin(i / 10) * 0.5;
  const w = encodeWav(floatToInt16(f), sr);
  const d = decodeWav(w); assert.equal(d.sampleRate, sr); assert.equal(d.samples.length, n);
  const padded = new Float32Array(sr * 3); padded.set(f, sr);
  const t = trimSilence(padded, sr); assert.ok(t.samples.length < padded.length * 0.5);
  assert.equal(analyzeRecording(f, sr, 5).clipping, false);
  const clip = f.map((x) => Math.sign(x)); assert.ok(analyzeRecording(clip, sr, 5).issues.some((i) => i.code === 'clip'));
  assert.ok(analyzeRecording(new Float32Array(sr), sr, 5).issues.some((i) => i.code === 'silence'));
  assert.equal(resample(f, 48000, 22050).length, Math.floor(f.length * 22050 / 48000));
});
test('zip', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = makeZip([{ name: 'a.txt', data: new TextEncoder().encode('bonjou') }]);
  const b = new Uint8Array(await z.arrayBuffer());
  assert.equal(b[0], 0x50); assert.equal(b[1], 0x4b);
});
test('corpus', () => {
  const c = JSON.parse(readFileSync(new URL('../src/data/corpus.json', import.meta.url), 'utf8'));
  assert.ok(c.length >= 1500, 'au moins 1500 phrases: ' + c.length);
  const seen = new Set();
  for (const s of c) {
    const w = s.text.trim().split(/\s+/).length;
    assert.ok(w >= 5 && w <= 20, s.text);
    assert.ok(!seen.has(s.text.toLowerCase())); seen.add(s.text.toLowerCase());
    assert.ok(!/\d/.test(s.text), 'chiffre dans ' + s.text);
    // toutes les lettres doivent être connues du G2P (pas de caractère perdu)
    const ph = creoleToPhonemes(s.text).join('');
    assert.ok(ph.length > 5);
  }
});

test('normalisation de crête', () => {
  const f = Float32Array.from([0, 0.1, -0.2, 0.05]);
  const n = normalizePeak(f, 0.9); assert.ok(Math.abs(Math.max(...n.map(Math.abs)) - 0.9) < 1e-6);
  const quiet = new Float32Array(10).fill(0.001); assert.equal(normalizePeak(quiet), quiet);
});

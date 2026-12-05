// Génère les icônes PNG (192, 512, maskable) sans dépendance : mini rasteriseur + encodeur PNG.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const inRR = (x, y, X, Y, W, H, r) => { const cx = Math.max(X + r, Math.min(x, X + W - r)), cy = Math.max(Y + r, Math.min(y, Y + H - r)); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };

function draw(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 512, pad = maskable ? 0.12 * 512 : 0; // zone de sécurité pour maskable
  const k = maskable ? 0.76 : 1;
  const T = (v) => (v - 256) * k + 256; // recentre/réduit le dessin
  const bars = [[96, 212, 88], [164, 160, 192], [232, 104, 304], [300, 160, 192], [368, 212, 88]];
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px + 0.5) / s, y = (py + 0.5) / s;
    let c = [0, 0, 0, 0];
    const inBg = maskable ? true : inRR(x, y, 0, 0, 512, 512, 112);
    if (inBg) { const t = (x + y) / 1024; c = [Math.round(31 + (11 - 31) * t), Math.round(58 + (26 - 58) * t), Math.round(138 + (74 - 138) * t), 255]; }
    for (const [bx, by, bh] of bars) if (inRR(x, y, T(bx), T(by), 44 * k, bh * k, 22 * k)) c = [255, 255, 255, 255];
    if (inRR(x, y, T(96), T(436), 316 * k, 14 * k, 7 * k)) c = [210, 16, 52, 255];
    buf.set(c, (py * size + px) * 4);
  }
  return buf;
}
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192, 192, draw(192, false)));
writeFileSync('public/icons/icon-512.png', png(512, 512, draw(512, false)));
writeFileSync('public/icons/icon-maskable-512.png', png(512, 512, draw(512, true)));
console.log('icônes générées');

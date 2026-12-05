// Lecture de ZIP « stockés » (sans compression) via Blob.slice : sans charger tout le fichier en mémoire.
// Suffisant pour les archives de voix créées par l'app (makeZip). Retourne [{name, size, blob}].
export async function readZip(blob) {
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const tailLen = Math.min(blob.size, 66000);
  const tail = new Uint8Array(await blob.slice(blob.size - tailLen).arrayBuffer());
  let e = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Fichier ZIP invalide');
  const count = u16(tail, e + 10), cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
  if (cdOff === 0xffffffff) throw new Error('ZIP64 non pris en charge');
  const cd = new Uint8Array(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const files = []; let p = 0;
  for (let n = 0; n < count; n++) {
    if (u32(cd, p) !== 0x02014b50) throw new Error('ZIP corrompu');
    const method = u16(cd, p + 10), csize = u32(cd, p + 20), usize = u32(cd, p + 24);
    const nl = u16(cd, p + 28), el = u16(cd, p + 30), cl = u16(cd, p + 32), lho = u32(cd, p + 42);
    const name = new TextDecoder().decode(cd.subarray(p + 46, p + 46 + nl));
    if (method !== 0) throw new Error('ZIP compressé non pris en charge : ' + name);
    const lh = new Uint8Array(await blob.slice(lho, lho + 30).arrayBuffer());
    const start = lho + 30 + u16(lh, 26) + u16(lh, 28);
    files.push({ name, size: usize, blob: blob.slice(start, start + csize) });
    p += 46 + nl + el + cl;
  }
  return files;
}

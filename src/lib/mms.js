// Tokenisation MMS-TTS (facebook/mms-tts-hat) : identique au VitsTokenizer officiel de transformers
// (minuscules, caractères hors vocabulaire supprimés — donc toute la ponctuation —, blanc 0 entre et autour des caractères).
export function parseTokens(txt) {
  const map = new Map();
  for (const line of String(txt).split('\n')) {
    const m = line.match(/^(.*) (\d+)\r?$/);
    if (m) map.set(m[1], +m[2]);
  }
  return map;
}

export function mmsIds(text, tokens) {
  // 1) minuscules ; 2) on ne garde que les caractères du vocabulaire (la ponctuation disparaît) ; 3) strip (blancs aux extrémités),
  // exactement comme VitsTokenizer.prepare_for_tokenization ; 4) un blanc (id 0) avant, entre et après les caractères.
  const kept = Array.from(String(text).toLowerCase().normalize('NFC')).filter((ch) => tokens.has(ch)).join('').trim();
  const ids = [0];
  for (const ch of kept) ids.push(tokens.get(ch), 0);
  return ids;
}

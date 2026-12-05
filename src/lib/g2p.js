// Phonémiseur créole haïtien (orthographe IPN) -> symboles IPA du jeu espeak "fr" de Piper.
// L'orthographe créole est quasi phonétique : des règles suffisent, sans espeak-ng.
// Le MÊME algorithme existe en Python dans training/ht_g2p.py (vérifié identique par les tests).
// Aucune dépendance.

const VOWELS = new Set(['a', 'e', 'è', 'ò', 'o', 'i', 'u']);
const isV = (c) => !!c && VOWELS.has(c);

const NASAL = '̃';

// Retourne un tableau de "phonèmes" (chaque élément = 1 point de code IPA, avec ̃ séparé comme espeak).
export function creoleToPhonemes(text) {
  let s = String(text ?? '').normalize('NFC').toLowerCase();
  s = s.replace(/[àâ]/g, 'a').replace(/[éê]/g, 'e').replace(/[ôö]/g, 'o').replace(/[îï]/g, 'i').replace(/ù/g, 'ou').replace(/ç/g, 's');
  const out = [];
  const chars = Array.from(s);
  const n = chars.length;
  const push = (...p) => { for (const x of p) for (const cp of Array.from(x)) out.push(cp); };

  for (let i = 0; i < n; ) {
    const c = chars[i], c1 = chars[i + 1], c2 = chars[i + 2];

    // Ponctuation et espaces
    if (c === ' ' || c === '\n' || c === '\t') { if (out[out.length - 1] !== ' ') push(' '); i++; continue; }
    if (',.;:!?-'.includes(c)) { push(c); i++; continue; }
    if (c === "'") { i++; continue; }
    if (/[0-9]/.test(c)) { i++; continue; }

    // Voyelles + n
    if (c === 'o' && c1 === 'u') {
      // "oun" = u + n ; "ou" = u
      push('u'); i += 2; continue;
    }
    if ((c === 'a' || c === 'e' || c === 'o' || c === 'è' || c === 'ò') && c1 === 'n') {
      const next = chars[i + 2];
      const base = { a: 'a', e: 'ɛ', o: 'ɔ', 'è': 'ɛ', 'ò': 'ɔ' }[c];
      const nasalBase = { a: 'ɑ', e: 'ɛ', o: 'ɔ', 'è': 'ɛ', 'ò': 'ɔ' }[c];
      if (c === 'è' || c === 'ò') { push(base); i++; continue; } // accent = voyelle orale, le n suit
      if (next === 'n') {
        // ann / enn / onn : voyelle orale + n
        push(c === 'e' ? 'ɛ' : base, 'n'); i += 3; continue;
      }
      if (isV(next) || next === 'y' || next === 'w') {
        // voyelle + n + voyelle : le n appartient à la syllabe suivante (a-na, e-ne)
        push(c === 'a' ? 'a' : c === 'e' ? 'e' : 'o'); i++; continue;
      }
      push(nasalBase, NASAL); i += 2; continue; // an / en / on nasals
    }
    if (c === 'u' && c1 === 'i') { push('ɥ', 'i'); i += 2; continue; }
    if (c === 'u') { push('y'); i++; continue; } // rare (emprunts)

    switch (c) {
      case 'a': push('a'); break;
      case 'e': push('e'); break;
      case 'è': push('ɛ'); break;
      case 'ò': push('ɔ'); break;
      case 'o': push('o'); break;
      case 'i': push('i'); break;
      case 'y': push('j'); break;
      case 'w': push('w'); break;
      case 'c':
        if (c1 === 'h') { push('ʃ'); i += 2; continue; }
        push('k'); break;
      case 't':
        if (c1 === 'c' && c2 === 'h') { push('t', 'ʃ'); i += 3; continue; }
        push('t'); break;
      case 'd':
        if (c1 === 'j') { push('d', 'ʒ'); i += 2; continue; }
        push('d'); break;
      case 'j': push('ʒ'); break;
      case 'g': push('ɡ'); break; // U+0261, comme dans la table Piper
      case 'r': push('ʁ'); break;
      case 's':
        push('s'); break;
      case 'z': push('z'); break;
      case 'x': push('k', 's'); break;
      case 'q': push('k'); break;
      case 'h': break; // muet
      case 'k': push('k'); break;
      case 'l': push('l'); break;
      case 'm': push('m'); break;
      case 'n': push('n'); break;
      case 'p': push('p'); break;
      case 'b': push('b'); break;
      case 'f': push('f'); break;
      case 'v': push('v'); break;
      default: break; // inconnu : ignoré
    }
    // consonne doublée (nn, mm, ll...) : on ne double pas le phonème sauf "nn" déjà géré
    i++;
    if (chars[i] === c && 'nmlsrtpkbdfgvz'.includes(c) && out.length) { i++; }
  }
  return out;
}

// Construit les ids Piper : ^ p1 _ p2 _ ... pn _ $   (BOS, phonèmes séparés par PAD, EOS)
// `clusters` (optionnel) = config.vowel_clusters de Piper 1.5 : [['a','ɪ'],...] fusionnés si la table a la clé « aɪ ».
export function phonemesToIds(phonemes, idMap, clusters = []) {
  const idOf = (k) => {
    const v = idMap[k];
    return Array.isArray(v) ? v : v === undefined ? null : [v];
  };
  const ids = [];
  const bos = idOf('^'), eos = idOf('$'), pad = idOf('_');
  if (bos) ids.push(...bos);
  for (let i = 0; i < phonemes.length; i++) {
    let p = phonemes[i];
    if (clusters.length && i + 1 < phonemes.length && clusters.some((c) => c[0] === p && c[1] === phonemes[i + 1]) && idOf(p + phonemes[i + 1])) { p += phonemes[i + 1]; i++; }
    const v = idOf(p);
    if (!v) continue;
    ids.push(...v);
    if (pad) ids.push(...pad);
  }
  if (eos) ids.push(...eos);
  return ids;
}

export function creoleToPiperIds(text, idMap) {
  return phonemesToIds(creoleToPhonemes(text), idMap);
}

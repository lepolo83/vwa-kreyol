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

// Construit les ids Piper à la manière OFFICIELLE (piper1-gpl, piper/phoneme_ids.py) :
//   ^ _ p1 _ p2 _ ... pn _ $   (BOS, PAD, puis chaque phonème suivi d'un PAD, EOS).
// `clusters` = config.vowel_clusters (liste de listes) : les séquences connues sont fusionnées comme le fait Piper
//   (toute longueur, la plus longue d'abord) ; un phonème absent de la table est ignoré (comme Piper).
// `bosPad` : PAD après BOS. Vrai pour les voix espeak (officiel). Faux = ancien comportement, conservé pour le
//   phonémiseur créole maison dont le notebook d'entraînement produit des ids sans ce PAD (voir training/ht_g2p.py).
export function phonemesToIds(phonemes, idMap, clusters = [], { bosPad = false } = {}) {
  const idOf = (k) => {
    const v = idMap[k];
    return Array.isArray(v) ? v : v === undefined ? null : [v];
  };
  const cl = new Set((clusters || []).map((c) => c.join('|')));
  const maxLen = (clusters || []).reduce((m, c) => Math.max(m, c.length), 0);
  const ids = [];
  const bos = idOf('^'), eos = idOf('$'), pad = idOf('_');
  if (bos) ids.push(...bos);
  if (bosPad && pad) ids.push(...pad);
  for (let i = 0; i < phonemes.length; i++) {
    let p = phonemes[i];
    for (let n = Math.min(maxLen, phonemes.length - i); n >= 2; n--) {
      if (cl.has(phonemes.slice(i, i + n).join('|'))) { p = phonemes.slice(i, i + n).join(''); i += n - 1; break; }
    }
    const v = idOf(p);
    if (!v) continue;
    ids.push(...v);
    if (pad) ids.push(...pad);
  }
  if (eos) ids.push(...eos);
  return ids;
}

// Piper (officiel) traite chaque phrase espeak séparément : la liste plate renvoyée par le phonémiseur WASM est
// coupée après chaque terminateur de phrase (. ? !). Retourne une liste de listes de phonèmes.
export function splitPhonemeSentences(phonemes) {
  const out = []; let cur = [];
  for (const p of phonemes) { cur.push(p); if (p === '.' || p === '?' || p === '!') { out.push(cur); cur = []; } }
  if (cur.length) out.push(cur);
  return out;
}

export function creoleToPiperIds(text, idMap) {
  return phonemesToIds(creoleToPhonemes(text), idMap);
}

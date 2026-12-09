// Variantes de réécriture phonétique d'un mot ou d'une expression (créole ou français).
// Pur JavaScript, sans dépendance : testé hors navigateur. Retourne 6 à 10 variantes DIFFÉRENTES du mot de départ
// (le mot tel qu'il est écrit est ajouté en tête par l'écran, comme point de comparaison).

const MAX = 10, MIN = 6;
const HT_V = 'aeèòoiu';
const FR_V = 'aeiouyàâäéèêëîïôöùûüœ';

const norm = (s) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
const isLetter = (c) => /\p{L}/u.test(c);

// remplace UNE occurrence (la n-ième) de `from` par `to`
function replaceNth(s, from, to, n) {
  let i = -1;
  for (let k = 0; k <= n; k++) { i = s.indexOf(from, i + 1); if (i < 0) return null; }
  return s.slice(0, i) + to + s.slice(i + from.length);
}
function eachOccurrence(s, from, to, out) {
  for (let n = 0; ; n++) { const r = replaceNth(s, from, to, n); if (r === null) break; out.push(r); }
}

// Découpage en syllabes (règle simple : une consonne entre deux voyelles ouvre la syllabe suivante ; deux consonnes se séparent).
export function syllabify(word, vowels) {
  const chars = Array.from(word);
  const isV = (c) => vowels.includes(c.toLowerCase());
  const out = [];
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    cur += c;
    if (!isV(c)) continue;
    // fin de noyau vocalique : on regarde ce qui suit
    let j = i + 1;
    while (j < chars.length && isV(chars[j])) { cur += chars[j]; i = j; j++; }
    // consonnes qui suivent
    let k = j; while (k < chars.length && !isV(chars[k]) && isLetter(chars[k])) k++;
    const nCons = k - j;
    if (k >= chars.length) { cur += chars.slice(j).join(''); i = chars.length; break; }            // dernière syllabe : tout le reste
    if (nCons >= 2) { cur += chars[j]; i = j; }                                                      // VCCV -> VC-CV
    out.push(cur); cur = '';
  }
  if (cur) out.push(cur);
  return out.filter(Boolean);
}
const hyphenate = (word, vowels) => word.split(' ').map((w) => { const s = syllabify(w, vowels); return s.length > 1 ? s.join('-') : w; }).join(' ');

// ---------------------------------------------------------------- créole
function variantsHt(word) {
  const w = word.toLowerCase();
  const fams = [];
  let c = [];
  const fam = () => { if (c.length) fams.push(c); c = []; };
  // e/è et o/ò : toutes les occurrences, puis une par une (accent déplacé d'une voyelle à l'autre)
  if (/[eè]/.test(w)) {
    c.push(w.replace(/è/g, 'e'), w.replace(/e(?![nu])/g, 'è').replace(/èè/g, 'è'));
    eachOccurrence(w, 'e', 'è', c); eachOccurrence(w, 'è', 'e', c);
  }
  if (/[oò]/.test(w)) {
    c.push(w.replace(/ò/g, 'o'), w.replace(/o(?![un])/g, 'ò'));
    eachOccurrence(w, 'o', 'ò', c); eachOccurrence(w, 'ò', 'o', c);
  }
  fam();
  // nasales an / en / on
  for (const [a, b] of [['an', 'en'], ['an', 'on'], ['en', 'an'], ['en', 'on'], ['on', 'an'], ['on', 'en']]) eachOccurrence(w, a, b, c);
  fam();
  // nasale -> voyelle orale + n (an -> ann)
  for (const n of ['an', 'en', 'on']) eachOccurrence(w, n, n + 'n', c);
  fam();
  // ou / u, ch / tch, j / dj
  eachOccurrence(w, 'ou', 'u', c); eachOccurrence(w, 'ch', 'tch', c); eachOccurrence(w, 'j', 'dj', c);
  fam();
  // découpage en syllabes avec traits d'union
  const hy = hyphenate(w, HT_V);
  if (hy !== w) c.push(hy, hy.replace(/-/g, ' '));
  fam();
  // lettres doublées : consonne finale, première consonne après voyelle, voyelle finale
  const last = w.match(/[^\s]$/)?.[0];
  if (last && !HT_V.includes(last)) c.push(w + last);
  if (last && HT_V.includes(last)) c.push(w + last);
  const m = w.match(/^(.*?[aeèòoiu])([^aeèòoiu\s-])([aeèòoiu])/);
  if (m) c.push(m[1] + m[2] + m[2] + w.slice(m[1].length + 1));
  fam();
  // accent déplacé : une voyelle ouverte sur la syllabe tonique (dernière) / première
  const syl = syllabify(w.replace(/\s+/g, ''), HT_V);
  if (syl.length > 1 && !/[èò]/.test(w) && !w.includes(' ')) {
    const L = syl.length - 1;
    for (const idx of [0, L]) {
      const s2 = syl.map((s, i) => (i === idx ? s.replace(/e/, 'è').replace(/o/, 'ò') : s));
      c.push(s2.join(''));
    }
  }
  fam();
  if (syl.length > 1 && !w.includes(' ')) c.push(syl.slice(0, -1).join('') + '-' + syl[syl.length - 1]);
  fam();
  return fams;
}

// ---------------------------------------------------------------- français
const FR_SWAPS = [
  ['ph', 'f'], ['f', 'ph'], ['qu', 'k'], ['ck', 'k'], ['ç', 's'], ['gn', 'ni'], ['tion', 'sion'], ['tion', 'syon'],
  ['eau', 'o'], ['au', 'o'], ['o', 'au'], ['ain', 'in'], ['ein', 'in'], ['in', 'ain'], ['im', 'ain'],
  ['ai', 'è'], ['ei', 'è'], ['ê', 'è'], ['è', 'ai'], ['é', 'er'], ['ez', 'é'], ['er', 'é'], ['et', 'è'],
  ['en', 'an'], ['an', 'en'], ['oi', 'oua'], ['ou', 'u'],
  ['ss', 's'], ['s', 'ss'], ['c', 'k'], ['x', 'ks'], ['y', 'i'], ['œu', 'eu'], ['eu', 'œu'], ['ch', 'sh'], ['j', 'g'],
  ['an', 'ant'], ['ent', 'ant'],
];
const LIAISON = { s: 'z', x: 'z', z: 'z', t: 't', d: 't', n: 'n', r: 'r', p: 'p' };

function variantsFr(word) {
  const w = word.toLowerCase();
  const fams = [];
  let c = [];
  const fam = () => { if (c.length) fams.push(c); c = []; };
  for (const [a, b] of FR_SWAPS) { eachOccurrence(w, a, b, c); fam(); }
  // c doux : ce/ci -> se/si ; g doux : ge/gi -> je/ji
  c.push(w.replace(/c(?=[eiéèê])/g, 's'), w.replace(/g(?=[eiéèê])/g, 'j'));
  fam();
  // lettres muettes finales retirées
  if (/(?<=[a-zàâéèêëîïôùûü])[sxtdp]$/.test(w) && w.length > 3) c.push(w.slice(0, -1));
  if (/ent$/.test(w) && w.length > 4) c.push(w.replace(/ent$/, ''));
  if (/e$/.test(w) && w.length > 3) c.push(w.slice(0, -1));
  fam();
  // syllabes séparées
  const hy = hyphenate(w, FR_V);
  if (hy !== w) c.push(hy, hy.replace(/-/g, ' '));
  fam();
  // liaisons entre les mots d'une expression : « les amis » -> « lé-z-amis », sans liaison -> « lé amis »
  const ws = w.split(' ');
  if (ws.length > 1) {
    let liaised = '', plain = '';
    for (let i = 0; i < ws.length; i++) {
      const cur = ws[i], next = ws[i + 1];
      if (next === undefined) { liaised += cur; plain += cur; break; }
      const lc = cur[cur.length - 1];
      const startsV = FR_V.includes(next[0]) || next[0] === 'h';
      if (startsV && LIAISON[lc] && cur.length > 1) { liaised += cur.slice(0, -1) + '-' + LIAISON[lc] + '-'; plain += cur + ' '; }
      else { liaised += cur + ' '; plain += cur + ' '; }
    }
    if (liaised !== w) c.push(liaised);
    c.push(ws.join('-'), ws.map((x) => hyphenate(x, FR_V)).join(' '));
  } else {
    // mot seul : variante « avec liaison » finale (… -z) pour tester une consonne finale prononcée
    const lc = w[w.length - 1];
    if ('sxztd'.includes(lc) && w.length > 2) c.push(w.slice(0, -1) + '-' + LIAISON[lc]);
  }
  fam();
  // accent tonique sur la dernière syllabe : trait d'union avant
  const syl = syllabify(w.replace(/\s+/g, ''), FR_V);
  if (syl.length > 1 && !w.includes(' ')) c.push(syl.slice(0, -1).join('') + '-' + syl[syl.length - 1]);
  // lettres doublées
  const m = w.match(/^(.*?[aeiouyàâéèêîôùû])([^aeiouyàâéèêîôùû\s-])([aeiouyàâéèêîôùûe])/);
  fam();
  if (m) c.push(m[1] + m[2] + m[2] + w.slice(m[1].length + 1));
  fam();
  return fams;
}

// Complète si le mot est très court (une lettre, une syllabe sans règle applicable…)
function padding(w, lang) {
  const chars = Array.from(w.replace(/\s+/g, ''));
  const out = [];
  const lastV = [...chars].reverse().find((x) => (lang === 'fr' ? FR_V : HT_V).includes(x));
  out.push(chars.join('-'), chars.join(' '));
  if (lastV) { out.push(w + lastV, w.replace(lastV, lastV + lastV)); }
  out.push(w + 'h', 'h' + w, w + w, w + '-' + w, w.replace(/\s+/g, '') + '.', w + w + w, 'h' + w + w, w + 'a', w + 'e');
  return out;
}

// Liste dédupliquée (comparaison insensible à la casse), sans le mot d'origine. 6 à 10 éléments.
export function makeVariants(input, lang = 'ht') {
  const word = norm(input);
  if (!word) return [];
  const key = (s) => s.toLowerCase();
  const seen = new Set([key(word)]);
  const out = [];
  const add = (v) => {
    v = norm(v);
    if (!v || !/\p{L}/u.test(v) || seen.has(key(v)) || v.length > word.length * 3 + 8) return;
    seen.add(key(v)); out.push(v);
  };
  const fams = (lang === 'fr' ? variantsFr : variantsHt)(word);
  // choix équilibré : une variante de chaque « famille » de règles à tour de rôle (voyelles, nasales, syllabes, doublées…)
  const pos = fams.map(() => 0);
  for (let more = true; more && out.length < MAX; ) {
    more = false;
    for (let f = 0; f < fams.length && out.length < MAX; f++) {
      while (pos[f] < fams[f].length) {
        const before = out.length; add(fams[f][pos[f]++]);
        if (out.length > before) { more = true; break; }
      }
      if (pos[f] < fams[f].length) more = true;
    }
  }
  for (const v of padding(word.toLowerCase(), lang)) { if (out.length >= MIN) break; add(v); }
  return out.slice(0, MAX);
}

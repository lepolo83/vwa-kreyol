// Normalisation du texte FRANÇAIS : nombres -> lettres (règles de 1990 non appliquées : tirets selon l'usage courant),
// dates, heures, montants (euros, dollars, gourdes), pourcentages, abréviations (M., Mme, Dr…), symboles, emojis.
// Aucune dépendance : fonctionne dans le navigateur et dans Node.
import { stripEmojis, splitSentences } from './normalize.js';
export { splitSentences };

const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const T = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };

// 0..99 ; `fin` = le nombre est final (pour « quatre-vingts »)
function lt100(n, fin) {
  if (n < 20) return U[n];
  if (n < 70) {
    const t = Math.floor(n / 10), u = n % 10;
    if (u === 0) return T[t];
    return T[t] + (u === 1 ? ' et un' : '-' + U[u]);
  }
  if (n < 80) { const u = n - 60; return 'soixante' + (u === 11 ? ' et onze' : '-' + U[u]); }
  if (n === 80) return fin ? 'quatre-vingts' : 'quatre-vingt';
  if (n < 100) return 'quatre-vingt-' + U[n - 80];
  return '';
}
function lt1000(n, fin) {
  if (n < 100) return lt100(n, fin);
  const c = Math.floor(n / 100), r = n % 100;
  let head = c === 1 ? 'cent' : U[c] + ' cent' + (r === 0 && fin ? 's' : '');
  return r ? head + ' ' + lt100(r, fin) : head;
}

export function numberToFrench(n, { fem = false } = {}) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'zéro';
  if (n >= 1e15) return String(n).split('').map((d) => U[+d]).join(' ');
  const parts = [];
  const scales = [[1e12, 'billion'], [1e9, 'milliard'], [1e6, 'million']];
  let rest = n;
  for (const [v, w] of scales) {
    const q = Math.floor(rest / v);
    if (q) { parts.push(lt1000(q, true) + ' ' + w + (q > 1 ? 's' : '')); rest %= v; }
  }
  const k = Math.floor(rest / 1000);
  if (k) {
    const r = rest % 1000;
    parts.push(k === 1 ? 'mille' : lt1000(k, false) + ' mille');
    rest = r;
  }
  if (rest) parts.push(lt1000(rest, true));
  let s = parts.join(' ').replace(/^un (million|milliard|billion)/, 'un $1');
  if (fem) s = s.replace(/\bun$/, 'une');
  return s;
}

export function ordinalFr(n, fem = false) {
  if (n === 1) return fem ? 'première' : 'premier';
  let s = numberToFrench(n);
  s = s.replace(/quatre-vingts$/, 'quatre-vingt').replace(/cents$/, 'cent').replace(/(million|milliard|billion)s$/, '$1');
  if (/cinq$/.test(s)) return s + 'uième';
  if (/neuf$/.test(s)) return s.slice(0, -1) + 'vième';
  if (/e$/.test(s)) return s.slice(0, -1) + 'ième';
  return s + 'ième';
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const digitsFr = (s) => s.replace(/\D/g, '').split('').map((d) => U[+d]).join(' ');

// "1 500" / "1.500" / "1 500 000" (séparateurs de milliers)  — la virgule est DÉCIMALE en français
const GROUP = String.raw`\d{1,3}(?:[   .]\d{3})+|\d+`;
const toInt = (s) => parseInt(s.replace(/[   .]/g, ''), 10);
const plural = (n, sing, plur) => (n === 1 ? sing : plur);

const ABBR = [
  [/\bav\.\s?J\.?-?C\.?/g, 'avant Jésus-Christ'], [/\bapr\.\s?J\.?-?C\.?/g, 'après Jésus-Christ'],
  [/\bMM\.(?=\s)/g, 'Messieurs'], [/\bM\.(?=\s)/g, 'Monsieur'], [/\bMmes\b\.?/g, 'Mesdames'], [/\bMme\b\.?/g, 'Madame'], [/\bMlle\b\.?/g, 'Mademoiselle'],
  [/\bMgr\b\.?/g, 'Monseigneur'], [/\bDrs\b\.?/g, 'Docteurs'], [/\bDr\b\.?/g, 'Docteur'], [/\bPr\b\.?(?=\s+[A-ZÉ])/g, 'Professeur'],
  [/\bRév\.(?=\s)/g, 'Révérend'], [/\bPst\.?(?=\s+[A-ZÉ])/g, 'Pasteur'],
  [/\bSts\b\.?/g, 'Saints'], [/\bSt\b\.?(?=[\s-]+\p{Lu})/gu, 'Saint'], [/\bSte\b\.?(?=[\s-]+\p{Lu})/gu, 'Sainte'],
  [/\bn°\s?/gi, 'numéro '], [/\bav\.(?=\s+[A-ZÉ0-9])/g, 'avenue'], [/\bbd\.?(?=\s+[A-ZÉ])/g, 'boulevard'], [/\btél\.?/gi, 'téléphone'],
  [/\betc\.?/gi, 'et cetera'], [/\bcf\.?/gi, 'voir'], [/\bex\./gi, 'exemple'], [/\benv\.\s?/g, 'environ '], [/\bc\.-à-d\.?/gi, "c'est-à-dire"],
  [/\bp\.(?=\s?\d)/g, 'page'], [/\bpp\.(?=\s?\d)/g, 'pages'], [/\bch\.(?=\s?\d)/g, 'chapitre'], [/\bvs\.?(?=\s)/gi, 'contre'],
  [/\bHT\b/g, 'Haïti'], [/\bONU\b/g, 'O N U'], [/\bUSA\b/g, 'U S A'],
];

export function normalizeFrench(input) {
  let t = String(input ?? '').normalize('NFC');
  t = stripEmojis(t);
  t = t.replace(/[‘’ʼ`´]/g, "'").replace(/[“”]/g, '"').replace(/\r\n?/g, '\n');
  for (const [re, rep] of ABBR) t = t.replace(re, rep);

  // Numéros de téléphone (10 chiffres par paires, ou chiffre à chiffre)
  t = t.replace(/(?<![\d.,])(\+?\d[\d ().-]{8,}\d)(?!\d)/g, (m, g) => {
    const d = g.replace(/\D/g, '');
    if (!/[ ().-]/.test(g) || /^\d{1,3}([ .]\d{3})+$/.test(g)) return m;
    if (d.length === 10) return ' ' + d.match(/\d\d/g).map((p) => (p[0] === '0' ? 'zéro ' + U[+p[1]] : numberToFrench(+p))).join(' ') + ' ';
    return ' ' + digitsFr(d) + ' ';
  });

  // Dates jj/mm/aaaa
  t = t.replace(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b/g, (m, d, mo, y) => {
    const di = +d, mi = +mo; if (mi < 1 || mi > 12 || di < 1 || di > 31) return m;
    return `${di === 1 ? 'premier' : numberToFrench(di)} ${MONTHS[mi - 1]} ${numberToFrench(+y)}`;
  });

  // Heures 14h30, 7 h, 14:30
  t = t.replace(/\b(\d{1,2})\s?(?:h|:)\s?(\d{2})\b/gi, (m, h, mn) => {
    const hh = +h, mm = +mn; if (hh > 24 || mm > 59) return m;
    return `${numberToFrench(hh, { fem: true })} ${plural(hh, 'heure', 'heures')}${mm ? ' ' + numberToFrench(mm) : ''}`;
  });
  t = t.replace(/\b(\d{1,2})\s?h\b/gi, (m, h) => `${numberToFrench(+h, { fem: true })} ${plural(+h, 'heure', 'heures')}`);

  // Ordinaux : 1er 1re 1ère 2e 2ème 3eme 2nd 2nde
  t = t.replace(/\b(\d+)\s?(?:er|re|ère)\b/g, (m, n) => ordinalFr(+n, /re|ère/.test(m)));
  t = t.replace(/\b(\d+)\s?(?:ème|eme|e|ᵉ)\b/g, (m, n) => ordinalFr(+n));
  t = t.replace(/\b2nde\b/g, 'seconde').replace(/\b2nd\b/g, 'second');

  // Pourcentages
  t = t.replace(new RegExp(`(${GROUP})(?:,(\\d+))?\\s?%`, 'g'), (m, a, dec) => `${numberToFrench(toInt(a))}${dec ? ' virgule ' + decimals(dec) : ''} pour cent`);

  // Montants
  const money = (n, one, many, fem = false) => `${numberToFrench(n, { fem })} ${plural(n, one, many)}`;
  const cur = [
    [/€/, 'euro', 'euros', false], [/EUR|euros?/i, 'euro', 'euros', false],
    [/\$|USD|dollars?|dola/i, 'dollar', 'dollars', false], [/HTG|gourdes?|gdes?|goud/i, 'gourde', 'gourdes', true],
  ];
  for (const [re, one, many, fem] of cur) {
    const src = re.source;
    t = t.replace(new RegExp(`(${GROUP})(?:,(\\d{1,2}))?\\s?(?:${src})(?![\\p{L}])`, 'giu'), (m, a, dec) => {
      const n = toInt(a); let s = money(n, one, many, fem);
      if (dec) { const c = +dec.padEnd(2, '0'); if (c) s += ` ${numberToFrench(c)}`; }
      return s;
    });
    t = t.replace(new RegExp(`(?:${src})\\s?(${GROUP})(?!\\d)`, 'gu'), (m, a) => (src.includes('\\$') || src.includes('€') ? money(toInt(a), one, many, fem) : m));
  }
  t = t.replace(new RegExp(`(?<![\\p{L}])G\\s?(${GROUP})(?!\\d)`, 'gu'), (m, a) => money(toInt(a), 'gourde', 'gourdes', true));
  t = t.replace(new RegExp(`(${GROUP})\\s?G(?![\\p{L}\\d])`, 'gu'), (m, a) => money(toInt(a), 'gourde', 'gourdes', true));

  // Unités courantes
  const unit = (sym, one, many) => (t = t.replace(new RegExp(`(${GROUP})(?:,(\\d+))?\\s?${sym}(?![\\p{L}\\d])`, 'gu'), (m, a, dec) => dec ? `${numberToFrench(toInt(a))} virgule ${decimals(dec)} ${many}` : `${numberToFrench(toInt(a))} ${plural(toInt(a), one, many)}`));
  unit('km', 'kilomètre', 'kilomètres'); unit('kg', 'kilo', 'kilos'); unit('cm', 'centimètre', 'centimètres');
  unit('mm', 'millimètre', 'millimètres'); unit('ml', 'millilitre', 'millilitres'); unit('m', 'mètre', 'mètres'); unit('g', 'gramme', 'grammes'); unit('l', 'litre', 'litres');
  t = t.replace(/(\d+)\s?°\s?C\b/g, (m, a) => `${numberToFrench(+a)} degrés Celsius`).replace(/(\d+)\s?°/g, (m, a) => `${numberToFrench(+a)} degrés`);

  // Nombres devant un nom féminin : « 21 heures » -> « vingt et une heures »
  t = t.replace(/\b(\d+)(?=\s(?:heures?|minutes?|secondes?|fois|semaines?|années?|personnes?|femmes?|filles?|pages?|gourdes?)\b)/g, (m, a) => numberToFrench(+a, { fem: true }));
  // Décimaux (virgule)
  t = t.replace(/\b(\d+),(\d+)\b/g, (m, a, b) => `${numberToFrench(+a)} virgule ${decimals(b)}`);
  // Entiers restants
  t = t.replace(new RegExp(GROUP, 'g'), (m) => {
    const clean = m.replace(/[   .]/g, '');
    return clean.length > 15 ? digitsFr(clean) : numberToFrench(parseInt(clean, 10));
  });

  // Symboles
  t = t.replace(/\s*&\s*/g, ' et ').replace(/\s*\+\s*/g, ' plus ').replace(/\s*=\s*/g, ' égale ')
    .replace(/@/g, ' arobase ').replace(/#/g, ' dièse ').replace(/\s*\/\s*/g, ' ').replace(/[*_~^|\\<>{}[\]]/g, ' ')
    .replace(/…/g, '...').replace(/\s*[–—]\s*/g, ', ');   // le point-virgule et les deux-points sont CONSERVÉS (pauses et intonation)
  t = t.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').trim();
  return t;
}

function decimals(b) {
  const zeros = b.match(/^0*/)[0].length;
  const rest = b.slice(zeros);
  const z = Array(zeros).fill('zéro').join(' ');
  if (!rest) return z;
  return (z ? z + ' ' : '') + numberToFrench(parseInt(rest, 10));
}

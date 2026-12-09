// Normalisation du texte créole haïtien : chiffres -> lettres, emojis, symboles, découpage en phrases.
// Aucune dépendance : fonctionne dans le navigateur et dans Node (tests).

const UNITS = ['zewo', 'en', 'de', 'twa', 'kat', 'senk', 'sis', 'sèt', 'uit', 'nèf'];
const TEENS = ['dis', 'onz', 'douz', 'trèz', 'katoz', 'kenz', 'sèz', 'disèt', 'divit', 'diznèf'];
// dizaines : [mot de la dizaine, préfixe pour 22..29 etc., mot pour "x1"]
const TENS = {
  2: ['ven', 'venn', 'venteyen'],
  3: ['trant', 'trann', 'tranteyen'],
  4: ['karant', 'karann', 'karanteyen'],
  5: ['senkant', 'senkann', 'senkanteyen'],
  6: ['swasant', 'swasann', 'swasanteyen'],
};

const MONTHS = [
  'janvye', 'fevriye', 'mas', 'avril', 'me', 'jen',
  'jiyè', 'out', 'septanm', 'oktòb', 'novanm', 'desanm',
];

export function below100(n) {
  if (n < 10) return UNITS[n];
  if (n < 20) return TEENS[n - 10];
  if (n < 60) {
    const t = Math.floor(n / 10), u = n % 10;
    const [base, pre, one] = TENS[t];
    if (u === 0) return base;
    if (u === 1) return one;
    const w = UNITS[u];
    // 22 -> vennde, 25 -> vennsenk (préfixe avec double n devant la consonne/voyelle)
    return pre + w;
  }
  if (n < 70) {
    const u = n % 10;
    if (u === 0) return 'swasant';
    if (u === 1) return 'swasanteyen';
    return 'swasann' + UNITS[u];
  }
  if (n < 80) {
    // 70..79 : swasanndis, swasannonz ...
    return 'swasann' + TEENS[n - 70];
  }
  if (n < 90) {
    const u = n - 80;
    if (u === 0) return 'katreven';
    if (u === 1) return 'katrevenen';
    return 'katreven' + UNITS[u];
  }
  return 'katreven' + TEENS[n - 90];
}

export function numberToCreole(n) {
  n = Math.floor(Math.abs(n));
  if (n < 100) return below100(n);
  if (n < 1000) {
    const c = Math.floor(n / 100), r = n % 100;
    const head = c === 1 ? 'san' : below100(c) + ' san';
    return r ? head + ' ' + below100(r) : head;
  }
  if (n < 1e6) {
    const k = Math.floor(n / 1000), r = n % 1000;
    const head = k === 1 ? 'mil' : numberToCreole(k) + ' mil';
    return r ? head + ' ' + numberToCreole(r) : head;
  }
  if (n < 1e9) {
    const m = Math.floor(n / 1e6), r = n % 1e6;
    const head = (m === 1 ? 'yon' : numberToCreole(m)) + ' milyon';
    return r ? head + ' ' + numberToCreole(r) : head;
  }
  if (n < 1e12) {
    const m = Math.floor(n / 1e9), r = n % 1e9;
    const head = (m === 1 ? 'yon' : numberToCreole(m)) + ' milya';
    return r ? head + ' ' + numberToCreole(r) : head;
  }
  // trop grand : lire chiffre par chiffre
  return String(n).split('').map((d) => UNITS[+d]).join(' ');
}

const ORD_IRREG = { 1: 'premye', 2: 'dezyèm', 3: 'twazyèm', 4: 'katriyèm', 5: 'senkyèm', 6: 'sizyèm', 9: 'nevyèm' };
export function ordinal(n) {
  if (ORD_IRREG[n]) return ORD_IRREG[n];
  return numberToCreole(n) + 'yèm';
}

function digitsOneByOne(s) {
  return s.replace(/\D/g, '').split('').map((d) => UNITS[+d]).join(' ');
}

const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}]/gu;
export function stripEmojis(t) {
  return t.replace(EMOJI_RE, ' ');
}

function parseIntClean(s) {
  return parseInt(s.replace(/[ .  ,](?=\d{3}(\D|$))/g, ''), 10);
}

// Un nombre écrit avec séparateurs de milliers (1 500 / 1.500 / 1,500) -> entier
const NUM = String.raw`\d{1,3}(?:[   .,]\d{3})+|\d+`;

function amountWord(n, unit) {
  const w = numberToCreole(n);
  return `${n === 1 ? 'yon' : w} ${unit}`;
}

export function normalizeText(input) {
  let t = String(input ?? '').normalize('NFC');
  t = stripEmojis(t);
  t = t.replace(/[‘’ʼ`´]/g, "'").replace(/[“”«»]/g, '"');
  t = t.replace(/\r\n?/g, '\n');

  // Numéros de téléphone / longues séries : chiffre par chiffre
  t = t.replace(/(?<![\d.,])\+?(\d[\d ().-]{7,}\d)(?![\d])/g, (m, g) => {
    const digits = g.replace(/\D/g, '');
    if (digits.length >= 8 && /[ ().-]/.test(g) && !/^\d{1,3}([ .,]\d{3})+$/.test(g)) return ' ' + digitsOneByOne(g) + ' ';
    return m;
  });

  // Dates jj/mm/aaaa ou jj-mm-aaaa
  t = t.replace(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b/g, (m, d, mo, y) => {
    const mi = parseInt(mo, 10);
    if (mi < 1 || mi > 12 || parseInt(d, 10) > 31) return m;
    const day = parseInt(d, 10) === 1 ? 'premye' : numberToCreole(parseInt(d, 10));
    return `${day} ${MONTHS[mi - 1]} ${numberToCreole(parseInt(y, 10))}`;
  });

  // Heures 7h30, 7:30, 7 h
  t = t.replace(/\b(\d{1,2})\s?[h:]\s?(\d{2})\b/gi, (m, h, mn) => {
    const hh = parseInt(h, 10), mm = parseInt(mn, 10);
    if (hh > 24 || mm > 59) return m;
    return `${numberToCreole(hh)} è${mm ? ' ' + numberToCreole(mm) : ''}`;
  });
  t = t.replace(/\b(\d{1,2})\s?h\b/gi, (m, h) => `${numberToCreole(parseInt(h, 10))} è`);

  // Ordinaux : 1ye 1è 1er 1ère 2yèm 2èm 3e
  t = t.replace(/\b(\d+)\s?(?:yèm|yem|èm|em|ye|è|er|ère|e)\b/gi, (m, n) => ordinal(parseInt(n, 10)));

  // Pourcentages
  t = t.replace(new RegExp(`(${NUM})(?:[.,](\\d+))?\\s?%`, 'g'), (m, a, dec) => {
    const base = numberToCreole(parseIntClean(a));
    return dec ? `${base} vigil ${digitsOneByOne(dec)} pousan` : `${base} pousan`;
  });

  // Montants : $100, 100$, 100 USD, 100 dola, 500 HTG, 500 gdes, G 500, 500 G
  const money = (n, unit) => amountWord(n, unit);
  t = t.replace(new RegExp(`\\$\\s?(${NUM})`, 'g'), (m, a) => money(parseIntClean(a), 'dola'));
  t = t.replace(new RegExp(`(${NUM})\\s?(?:\\$|USD|dola|dollars?)(?![\\p{L}])`, 'giu'), (m, a) => money(parseIntClean(a), 'dola'));
  t = t.replace(new RegExp(`(?:HTG|gdes?|gourdes?|goud|G)\\s?(${NUM})(?!\\d)`, 'g'), (m, a) => money(parseIntClean(a), 'goud'));
  t = t.replace(new RegExp(`(${NUM})\\s?(?:HTG|gdes?|gourdes?|goud|G)(?![\\p{L}\\d])`, 'gu'), (m, a) => money(parseIntClean(a), 'goud'));
  t = t.replace(new RegExp(`(${NUM})\\s?(?:€|euros?)`, 'giu'), (m, a) => money(parseIntClean(a), 'ewo'));

  // Décimaux : 3,5 ou 3.5  (pas si c'est un séparateur de milliers)
  t = t.replace(/\b(\d+)[.,](\d{1,2})\b(?!\d)/g, (m, a, b) => `${numberToCreole(parseInt(a, 10))} vigil ${b.length === 2 && b[0] === '0' ? 'zewo ' + numberToCreole(parseInt(b, 10)) : numberToCreole(parseInt(b, 10))}`);

  // Entiers restants (avec séparateurs de milliers éventuels)
  t = t.replace(new RegExp(NUM, 'g'), (m) => {
    const clean = m.replace(/[   .,]/g, '');
    if (clean.length > 12) return digitsOneByOne(clean);
    return numberToCreole(parseInt(clean, 10));
  });

  // Symboles
  t = t.replace(/\s*&\s*/g, ' ak ').replace(/\s*\+\s*/g, ' plis ').replace(/\s*=\s*/g, ' egal ')
    .replace(/@/g, ' arobaz ').replace(/#/g, ' dyez ').replace(/\s*\/\s*/g, ' ').replace(/[*_~^|\\<>{}[\]]/g, ' ')
    .replace(/…/g, '...').replace(/[–—]/g, ', ');
  t = t.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').trim();
  return t;
}

// Découpe en phrases (une phrase par . ! ? … ou saut de ligne), avec re-découpage des phrases trop longues.
export function splitSentences(text, maxLen = 220) {
  const out = [];
  const paras = String(text ?? '').split(/\n+/);
  for (const p of paras) {
    const parts = p.match(/[^.!?…]+(?:[.!?…]+(?:[  ]*»|["')\]”’])*|$)/g) || [];   // « Quoi ? » : le guillemet fermant reste avec sa phrase
    for (let s of parts) {
      s = s.trim();
      if (!s || !/[\p{L}\p{N}]/u.test(s)) continue;
      if (s.length <= maxLen) { out.push(s); continue; }
      // re-découper sur , ; :
      let cur = '';
      for (const c of s.split(/(?<=[,;:])\s+/)) {
        if ((cur + ' ' + c).trim().length > maxLen && cur) { out.push(cur.trim()); cur = c; }
        else cur = (cur + ' ' + c).trim();
      }
      if (cur) out.push(cur.trim());
    }
  }
  return out;
}

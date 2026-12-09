// « Mes mots » : mots enregistrés avec « Montre-moi comment on dit ». Chaque mot reçoit 3 courtes phrases à enregistrer au Studio.
// Identifiants : mw0001 (créole) / fmw0001 (français) pour le mot, puis …a, …b, …c pour les phrases. Réglage « mywords_<lang> ».
export const MYWORDS_CAT = 'Mo mwen yo / Mes mots';
export const myKey = (lang) => (lang === 'fr' ? 'mywords_fr' : 'mywords_ht');
export const myPrefix = (lang) => (lang === 'fr' ? 'fmw' : 'mw');

const POOL = {
  ht: [
    'Mwen vle pale de {w} jodi a.', 'Ou konnen {w} ?', 'Se {w} mwen te di.', 'Tanpri, repete {w} ankò.', 'Nou pral pale de {w} ansanm.',
    'Mwen tande moun ap di {w}.', 'Ki sa {w} vle di ?', 'Jodi a, mwen aprann di {w}.',
  ],
  fr: [
    'Je voudrais parler de {w} aujourd\'hui.', 'Connaissez-vous {w} ?', 'C\'est bien {w} que j\'ai dit.', 'Répétez {w}, s\'il vous plaît.', 'Nous allons parler de {w} ensemble.',
    'J\'ai entendu quelqu\'un dire {w}.', 'Que veut dire {w} ?', 'Aujourd\'hui, j\'apprends à dire {w}.',
  ],
};
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };

// 3 phrases distinctes contenant le mot (choix déterministe selon le mot)
export function makeSentences(word, lang = 'ht') {
  const pool = POOL[lang === 'fr' ? 'fr' : 'ht'], w = String(word).trim();
  const start = hash(w.toLowerCase()) % pool.length;
  return [0, 1, 2].map((i) => pool[(start + i * 3) % pool.length].replace('{w}', w));
}

export function nextWordId(list, lang) {
  const re = new RegExp('^' + myPrefix(lang) + '(\\d+)');
  const n = list.reduce((m, e) => Math.max(m, +(e.id.match(re)?.[1] || 0)), 0);
  return myPrefix(lang) + String(n + 1).padStart(4, '0');
}

// Ajoute (ou retrouve) le mot. Retourne { list, entry, isNew }. Les phrases sont conservées si le mot existe déjà.
export function upsertWord(list, lang, word, now = Date.now()) {
  const w = String(word).trim();
  const found = list.find((e) => e.word.toLowerCase() === w.toLowerCase());
  if (found) return { list, entry: found, isNew: false };
  const id = nextWordId(list, lang);
  const entry = { id, word: w, date: now, sentences: makeSentences(w, lang).map((text, i) => ({ id: id + 'abc'[i], text })) };
  return { list: [...list, entry], entry, isNew: true };
}

// Éléments du Studio : le mot puis ses phrases
export const studioItems = (list) => list.flatMap((e) => [{ id: e.id, text: e.word, cat: MYWORDS_CAT }, ...e.sentences.map((s) => ({ id: s.id, text: s.text, cat: MYWORDS_CAT }))]);

// Fusion à l'import (ajoute ce qui manque, ne remplace rien)
export function mergeWords(list, incoming) {
  const out = [...list];
  for (const e of incoming || []) {
    if (!e || typeof e.id !== 'string' || typeof e.word !== 'string' || !Array.isArray(e.sentences)) continue;
    if (out.some((x) => x.id === e.id || x.word.toLowerCase() === e.word.toLowerCase())) continue;
    out.push({ id: e.id, word: e.word, date: e.date || 0, sentences: e.sentences.filter((s) => s && typeof s.id === 'string' && typeof s.text === 'string').map((s) => ({ id: s.id, text: s.text })) });
  }
  return out;
}

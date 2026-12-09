// Plan de lecture : texte déjà normalisé -> segments à synthétiser, avec la pause à insérer APRÈS chaque segment.
//   - phrase  : coupée sur . ! ? …  (le signe final reste attaché à la phrase : il pilote l'intonation)
//   - proposition : coupée sur , ; :  (le signe reste attaché ; la pause est réglable)
//   - paragraphe : saut de ligne (pause plus longue)
// Toutes les durées sont en secondes. Avec les 4 pauses de ponctuation à 0, aucune coupure interne n'est faite
// (ancien comportement : une phrase = un segment).
import { splitSentences } from './normalize.js';

export const PUNCT_DEFAULT = { comma: 0.15, semi: 0.25, ellipsis: 0.4, para: 0.8 };
export const SENTENCE_PAUSE_DEFAULT = 0.4;

const ELLIPSIS_END = /(\.\.\.|…)["')\]»”’]*\s*$/;

export function normalizePunct(p) {
  const o = { ...PUNCT_DEFAULT };
  for (const k of Object.keys(o)) if (p && Number.isFinite(+p[k]) && p[k] !== null && p[k] !== '') o[k] = Math.max(0, +p[k]);
  return o;
}

// Coupe une phrase en propositions : « Bonjour, comment allez-vous ? » -> ['Bonjour,', 'comment allez-vous ?']
export function splitClauses(sentence) {
  const parts = sentence.split(/(?<=[,;:])\s+|(?<=\.\.\.|…)\s+(?=\S)/u).map((x) => x.trim()).filter(Boolean);
  // une proposition sans aucune lettre/chiffre (ex. « », « — ») est recollée à la précédente
  const out = [];
  for (const c of parts) {
    if (!/[\p{L}\p{N}]/u.test(c) && out.length) out[out.length - 1] += ' ' + c;
    else out.push(c);
  }
  return out;
}

const clausePause = (clause, pn) => {
  if (ELLIPSIS_END.test(clause)) return pn.ellipsis;
  const last = clause.replace(/["')\]»”’\s]+$/u, '').slice(-1);
  if (last === ',') return pn.comma;
  if (last === ';' || last === ':') return pn.semi;
  return 0;
};

// -> [{ text, phon, pauseAfter, para, sent }]   `text` = texte affiché ; `phon` = texte envoyé au phonémiseur
export function buildSegments(prepared, { sentencePause = SENTENCE_PAUSE_DEFAULT, punct } = {}) {
  const pn = normalizePunct(punct);
  const split = pn.comma > 0 || pn.semi > 0 || pn.ellipsis > 0;
  const paras = String(prepared ?? '').split(/\n+/).map((p) => p.trim()).filter((p) => /[\p{L}\p{N}]/u.test(p));
  const segs = [];
  let sentNo = 0;
  paras.forEach((para, pi) => {
    const sents = splitSentences(para);
    sents.forEach((sent, si) => {
      sentNo++;
      const lastOfPara = si === sents.length - 1;
      const lastOfAll = lastOfPara && pi === paras.length - 1;
      const clauses = split ? splitClauses(sent) : [sent];
      clauses.forEach((cl, ci) => {
        const lastClause = ci === clauses.length - 1;
        let pause;
        if (!lastClause) pause = clausePause(cl, pn);
        else {
          pause = lastOfAll ? 0 : lastOfPara ? Math.max(pn.para, sentencePause) : sentencePause;
          if (!lastOfAll && ELLIPSIS_END.test(cl)) pause = Math.max(pause, pn.ellipsis);
        }
        // « ... » au milieu d'une phrase : l'intonation reste « suspendue » (virgule) pour le phonémiseur
        const phon = !lastClause ? cl.replace(/(\.\.\.|…)(["')\]»”’]*)\s*$/u, ',') : cl;
        segs.push({ text: cl, phon, pauseAfter: pause, para: pi, sent: sentNo });
      });
    });
  });
  return segs;
}

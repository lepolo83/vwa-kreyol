// Choix de la voix de synthèse pour une langue, et voix recommandée à télécharger si aucune n'est installée.
export const RECOMMENDED = { ht: { id: 'base', kind: 'base' }, fr: { id: 'cat:fr_FR-siwis-medium', kind: 'catalog', catalogId: 'fr_FR-siwis-medium' } };

// voices : liste de listVoices() ; prefs : réglages « genprefs ». Retourne la voix installée à utiliser, ou undefined.
export function pickVoice(voices, lang, prefs = {}) {
  const cand = (voices || []).filter((v) => v.installed && v.lang === lang);
  return cand.find((x) => x.id === prefs.voices?.[lang]) || cand[0];
}
// Retourne { voice } si une voix est utilisable, sinon { missing: voix recommandée (entrée de la liste) }
export function voiceStatus(voices, lang, prefs = {}) {
  const voice = pickVoice(voices, lang, prefs);
  if (voice) return { voice };
  const rec = (voices || []).find((v) => v.id === RECOMMENDED[lang === 'fr' ? 'fr' : 'ht'].id);
  return { missing: rec || null, recommended: RECOMMENDED[lang === 'fr' ? 'fr' : 'ht'] };
}

// Un dictionnaire de prononciation SÉPARÉ par langue (ht : clé « dict » comme avant ; fr : « dict_fr »).
import { getSetting, setSetting } from './db.js';
import { DEFAULT_ENTRIES, DEFAULT_ENTRIES_FR } from './lib/pronounce.js';

export const dictKey = (lang) => (lang === 'fr' ? 'dict_fr' : 'dict');
export const defaultsFor = (lang) => (lang === 'fr' ? DEFAULT_ENTRIES_FR : DEFAULT_ENTRIES);
export async function loadDictionary(lang) {
  let d = await getSetting(dictKey(lang), null);
  if (!d) { d = defaultsFor(lang).map((e) => ({ ...e })); await setSetting(dictKey(lang), d); }
  return d;
}
export const saveDictionary = (lang, d) => setSetting(dictKey(lang), d);

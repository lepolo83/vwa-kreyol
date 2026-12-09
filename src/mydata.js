// Données personnelles liées à « Montre-moi comment on dit » : enregistrements de mots (mw… / fmw…), liste « Mes mots », dictionnaires.
// Ajoutées à l'archive d'export des voix et rejouées à l'import SANS jamais écraser l'existant.
import { dbGet, dbSet, dbEntries, getSetting, setSetting } from './db.js';
import { mergeWords, myKey } from './lib/mywords.js';
import { mergeDictEntries } from './lib/dictentries.js';
import { dictKey } from './dictstore.js';

const isMine = (id) => /^f?mw\d/.test(id);
const LANGS = ['ht', 'fr'];

export async function collectMyData() {
  const files = [], recs = [];
  for (const [id, r] of await dbEntries('recs')) {
    if (!isMine(id) || !r?.wav) continue;
    files.push({ name: `data/clips/${id}.wav`, data: new Uint8Array(await r.wav.arrayBuffer()) });
    recs.push({ id, lang: r.lang, text: r.text, dur: r.dur, date: r.date, q: r.q || [] });
  }
  const mywords = {}, dicts = {};
  for (const l of LANGS) { mywords[l] = await getSetting(myKey(l), []); dicts[l] = (await getSetting(dictKey(l), [])).filter((e) => e.clip || e.useVoice); }
  const has = recs.length || LANGS.some((l) => mywords[l].length);
  if (has) files.push({ name: 'data/mydata.json', data: new TextEncoder().encode(JSON.stringify({ format: 1, recs, mywords, dicts })) });
  return { files, count: recs.length, has: !!has };
}

// by : Map nom -> {blob}. Retourne { recs: n ajoutés }
export async function applyMyData(by) {
  const f = by.get('data/mydata.json');
  if (!f) return { recs: 0 };
  const j = JSON.parse(await f.blob.text());
  let n = 0;
  for (const r of j.recs || []) {
    if (!isMine(r.id) || await dbGet('recs', r.id)) continue;
    const w = by.get(`data/clips/${r.id}.wav`); if (!w) continue;
    await dbSet('recs', r.id, { id: r.id, lang: r.lang, text: r.text, dur: r.dur, date: r.date, q: r.q || [], wav: new Blob([await w.blob.arrayBuffer()], { type: 'audio/wav' }) }); n++;
  }
  for (const l of LANGS) {
    if (j.mywords?.[l]) await setSetting(myKey(l), mergeWords(await getSetting(myKey(l), []), j.mywords[l]));
    if (j.dicts?.[l]?.length) { const cur = await getSetting(dictKey(l), null); if (cur) await setSetting(dictKey(l), mergeDictEntries(cur, j.dicts[l])); }
  }
  return { recs: n };
}

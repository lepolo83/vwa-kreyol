// Entrées du dictionnaire : { from, to, useVoice?, clip?, variants? }. Nettoyage à l'import et fusion sans écrasement.
export function cleanEntry(x) {
  if (!x || typeof x.from !== 'string' || typeof x.to !== 'string') return null;
  const e = { from: x.from, to: x.to };
  if (typeof x.clip === 'string' && /^f?mw\d+$/.test(x.clip)) { e.clip = x.clip; e.useVoice = x.useVoice === true; }
  if (Array.isArray(x.variants)) e.variants = x.variants.filter((v) => typeof v === 'string').slice(0, 12);
  return e;
}
// Ajoute les entrées dont le mot est absent ; pour un mot présent sans enregistrement, apporte le clip (jamais l'inverse).
export function mergeDictEntries(dict, incoming) {
  const out = dict.map((e) => ({ ...e }));
  for (const raw of incoming || []) {
    const x = cleanEntry(raw); if (!x) continue;
    const i = out.findIndex((d) => d.from.toLowerCase() === x.from.toLowerCase());
    if (i < 0) out.push(x);
    else if (x.clip && !out[i].clip) out[i] = { ...out[i], clip: x.clip, useVoice: x.useVoice };
  }
  return out;
}

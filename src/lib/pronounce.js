// Dictionnaire de prononciation : mot écrit -> façon de le dire (réécriture avant synthèse).
// Entrées de départ : à ajuster avec le bouton « Tande » (écouter) selon votre oreille.
export const DEFAULT_ENTRIES = [
  { from: 'Zòn Kretyen', to: 'Zòn Kretyen' },
  { from: 'Jezi', to: 'Jezi' },
  { from: 'Bondye', to: 'Bondye' },
  { from: 'Lepolo', to: 'Lepolo' },
  { from: 'Sentespri', to: 'Sen Espri' },
  { from: 'Alelouya', to: 'Alelouya' },
  { from: 'Dr', to: 'doktè' },
  { from: 'Pas', to: 'pastè' },
  { from: 'Msye', to: 'misyè' },
  { from: 'Mdam', to: 'madam' },
  { from: 'etc', to: 'eksetera' },
  { from: 'WhatsApp', to: 'wotsap' },
  { from: 'Facebook', to: 'fèsbouk' },
  { from: 'YouTube', to: 'youtib' },
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Applique les entrées (les plus longues d'abord), mots entiers, insensible à la casse.
export function applyDictionary(text, entries) {
  const list = (entries || []).filter((e) => e.from && e.from.trim()).sort((a, b) => b.from.length - a.from.length);
  let t = text;
  for (const e of list) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(e.from.trim())}(?![\\p{L}\\p{N}])`, 'giu');
    t = t.replace(re, () => e.to);
  }
  return t;
}

// Chargeur navigateur de la phonémisation espeak-ng (WASM, hors ligne : fichiers servis par l'app).
import { phonemizeBatch } from './lib/espeak.js';
import { baseUrl } from './lib/util.js';

let loading;
function loadFactory() {
  if (typeof window.createPiperPhonemize === 'function') return Promise.resolve(window.createPiperPhonemize);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = baseUrl('phonemize/piper_phonemize.js');
    s.onload = () => (typeof window.createPiperPhonemize === 'function' ? resolve(window.createPiperPhonemize) : reject(new Error('Phonémiseur introuvable')));
    s.onerror = () => reject(new Error('Impossible de charger le phonémiseur espeak-ng'));
    document.head.appendChild(s);
  });
  return loading;
}

export async function espeakPhonemes(texts, voice = 'fr') {
  const create = await loadFactory();
  return phonemizeBatch(create, texts, voice, (f) => baseUrl('phonemize/' + f));
}

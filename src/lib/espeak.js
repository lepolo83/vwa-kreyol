// Phonémisation espeak-ng (via piper_phonemize WASM) : texte -> liste de phonèmes IPA (1 point de code par élément).
// `create` = la fonction createPiperPhonemize (navigateur : script global ; Node : require). Sans dépendance.
// Une instance WASM par lot de 80 phrases : l'instance s'épuise après quelques centaines d'appels et la ligne de
// commande a une taille limitée.
const CHUNK = 80;
export async function phonemizeBatch(create, texts, voice, locateFile) {
  const out = [];
  const errs = [];
  for (let i = 0; i < texts.length; i += CHUNK) {
    const part = texts.slice(i, i + CHUNK);
    const lines = [];
    const m = await create({ print: (d) => lines.push(d), printErr: (d) => errs.push(String(d)), locateFile });
    const input = JSON.stringify(part.map((text) => ({ text: String(text).trim() })));
    try {
      m.callMain(['-l', voice, '--input', input, '--espeak_data', '/espeak-ng-data']);
    } catch (e) {
      if (!(e && (e.name === 'ExitStatus' || /exit/i.test(String(e.message || e))))) throw e;
    }
    for (const l of lines) {
      try { const j = JSON.parse(l); if (j && Array.isArray(j.phonemes)) out.push(j.phonemes); } catch { /* ligne de log */ }
    }
    if (out.length !== i + part.length) throw new Error(`Phonémisation incomplète (${out.length}/${i + part.length}) ${errs.slice(0, 2).join(' ')}`);
  }
  return out;
}

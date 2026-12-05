import guide from '../../GUIDE.md?raw';
import { md } from '../lib/md.js';
import { toast } from '../lib/util.js';

export async function mount(root) {
  root.innerHTML = `
  <section class="card"><div class="row"><button class="btn primary" data-s="help">❓ Èd · Aide</button><button class="btn" data-s="about">ℹ️ A pwopo · À propos</button></div></section>
  <section class="card prose" id="pane"></section>`;
  const pane = root.querySelector('#pane');
  const about = `
  <h2>Vwa Kreyòl</h2>
  <p>Jeneratè vwa òf an kreyòl ayisyen, ki mache san entènèt. <br><span class="muted">Générateur de voix off en créole haïtien, 100 % hors ligne.</span></p>
  <p><strong>Developpé par Lepolo</strong> · <span class="muted">Développé par Lepolo</span><br>Idantifyan teknik : <code>com.lepolo.vwakreyol</code> · Vèsyon 1.0.0</p>
  <h3>⚠️ Lisans modèl de baz la / Licence du modèle de base</h3>
  <p>Vwa debaz la se <strong>facebook/mms-tts-hat</strong> (Meta MMS) anba lisans <strong>CC-BY-NC 4.0</strong> : <strong>itilizasyon non komèsyal sèlman</strong>. Ou pa gen dwa vann oswa itilize vwa sa a pou yon pwojè komèsyal san otorizasyon.</p>
  <p class="muted">Le modèle de base est sous licence CC-BY-NC 4.0 : usage <strong>non commercial uniquement</strong>. Les audios générés avec cette voix héritent de cette restriction. Votre propre voix entraînée (module « Vwa mwen ») vous appartient, mais vérifiez la licence du checkpoint de départ utilisé dans Colab.</p>
  <h3>Kredi / Crédits</h3>
  <ul><li>Meta AI — MMS-TTS (VITS), CC-BY-NC 4.0</li><li>Conversion ONNX : willwade/mms-tts-multilingual-models-onnx (format sherpa-onnx)</li><li>ONNX Runtime Web (MIT) · lamejs (LGPL) · Piper / piper1-gpl pour l'entraînement de votre voix</li></ul>
  <h3>Done prive / Vie privée</h3>
  <p>Tout rete sou aparèy ou a. Pa gen sèvè, pa gen kont. Anrejistreman ou yo sove nan navigatè a (IndexedDB). <span class="muted">Tout reste sur votre appareil.</span></p>
  <p><button class="btn danger small" id="reset">Efase tout done yo / Effacer toutes les données</button></p>`;
  const show = (s) => { pane.innerHTML = s === 'help' ? md(guide) : about; root.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('primary', b.dataset.s === s)); pane.querySelector('#reset')?.addEventListener('click', async () => {
    if (!confirm('Sa pral efase TOUT (anrejistreman, vwa, dikisyonè). Kontinye ? / Tout effacer ?')) return;
    const dbs = await indexedDB.databases?.(); for (const d of dbs || []) indexedDB.deleteDatabase(d.name);
    for (const k of await caches.keys()) if (k.startsWith('vwa-models')) await caches.delete(k);
    toast('Efase. Rechaje paj la. / Effacé, rechargez.'); }); };
  root.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => show(b.dataset.s)));
  show(location.hash === '#more-about' ? 'about' : 'help');
}

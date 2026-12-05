import guide from '../../GUIDE.md?raw';
import { md } from '../lib/md.js';
import { toast } from '../lib/util.js';
import { t, t2, L, getLang } from '../i18n.js';

const part = (lang) => { const [ht, fr] = guide.split('<!--FR-->'); return (lang === 'fr' ? fr : ht).trim(); };

export async function mount(root) {
  root.innerHTML = `
  <section class="card"><div class="row"><button class="btn primary" data-s="help">❓ ${t('more.help')}</button><button class="btn" data-s="about">ℹ️ ${t('more.about')}</button></div></section>
  <section class="card prose" id="pane"></section>`;
  const pane = root.querySelector('#pane');
  const about = () => `
  <h2>Vwa Kreyòl</h2>
  <p>${t('about.desc')}</p>
  <p><strong>${t('about.by')}</strong><br>${t('about.id')} : <code>com.lepolo.vwakreyol</code> · ${t('about.version')} 2.0.0</p>
  <h3>${t('about.lic.title')}</h3>
  <p>${t('about.lic.ht')}</p><p>${t('about.lic.fr')}</p>
  <h3>${t('about.frozen.title')}</h3><p>${t('about.frozen.text')}</p>
  <h3>${t('about.credits')}</h3>
  <ul><li>Meta AI — MMS-TTS (VITS), CC-BY-NC 4.0 · conversion ONNX : willwade/mms-tts-multilingual-models-onnx</li>
  <li>Piper (rhasspy / OHF-voice) — voix fr_FR : siwis, tom, upmc, mls, gilles</li>
  <li>espeak-ng (GPL) via piper-phonemize WASM — @diffusionstudio/piper-wasm (MIT)</li>
  <li>ONNX Runtime Web (MIT) · lamejs (LGPL)</li></ul>
  <h3>${t('about.privacy')}</h3><p>${t('about.privacy.text')}</p>
  <p><button class="btn danger small" id="reset">${t('about.reset')}</button></p>`;
  const show = (s) => {
    pane.innerHTML = s === 'help' ? md(part(getLang())) : about();
    root.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('primary', b.dataset.s === s));
    pane.querySelector('#reset')?.addEventListener('click', async () => {
      if (!confirm(t2('about.confirmreset'))) return;
      const dbs = await indexedDB.databases?.(); for (const d of dbs || []) indexedDB.deleteDatabase(d.name);
      for (const k of await caches.keys()) if (k.startsWith('vwa-models')) await caches.delete(k);
      toast(t('about.reseted'));
    });
  };
  root.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => show(b.dataset.s)));
  show('help');
}

import './style.css';
import { $, $$ } from './lib/util.js';
import { requestPersistence } from './db.js';
import { t, L, getLang, setLang, onLang } from './i18n.js';

const views = {
  gen: () => import('./ui/generator.js'),
  dict: () => import('./ui/dictionary.js'),
  studio: () => import('./ui/studio.js'),
  voices: () => import('./ui/voices.js'),
  more: () => import('./ui/more.js'),
};
let current = null;
let unmount = null;

async function show(tab, force = false) {
  if (!views[tab]) tab = 'gen';
  if (current === tab && !force) return;
  try { unmount?.(); } catch { /* ignore */ }
  unmount = null; current = tab;
  $$('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const root = $('#view');
  root.innerHTML = '<p class="muted">…</p>';
  let mod;
  try { mod = await views[tab](); }
  catch (e) {
    // Après une mise à jour de l'app, une page déjà ouverte peut référencer d'anciens fichiers : un seul rechargement suffit.
    const k = 'vwa_reloaded_once';
    let seen = true; try { seen = !!sessionStorage.getItem(k); if (!seen) sessionStorage.setItem(k, '1'); } catch { /* stockage indisponible : pas de boucle */ }
    if (!seen) { location.reload(); return; }
    root.innerHTML = '<p class="msg bad">' + e.message + '</p>'; return;
  }
  try { sessionStorage.removeItem('vwa_reloaded_once'); } catch { /* ignore */ }
  if (current !== tab) return;
  root.innerHTML = '';
  unmount = (await mod.mount(root)) || null;
  if (!force) window.scrollTo(0, 0);
  if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
}
window.vwaShow = show;

// textes fixes de l'interface (en-tête, navigation, pied de page)
function applyStatic() {
  document.documentElement.lang = getLang();
  $$('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  $$('[data-i18n-l]').forEach((e) => { e.innerHTML = L(e.dataset.i18nL); });
  $('#ui-lang').value = getLang();
  net();
}
function net() {
  const c = $('#net'); const on = navigator.onLine;
  c.textContent = t(on ? 'net.on' : 'net.off');
  c.className = 'chip ' + (on ? 'on' : 'off');
}
$('#ui-lang').addEventListener('change', (e) => setLang(e.target.value));
onLang(() => { applyStatic(); show(current || 'gen', true); });
addEventListener('online', net); addEventListener('offline', net);

$$('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
window.addEventListener('hashchange', () => show(location.hash.slice(1)));

// Installation PWA
let deferred;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#btn-install').classList.remove('hidden'); });
$('#btn-install').addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt(); await deferred.userChoice; deferred = null; $('#btn-install').classList.add('hidden');
});
addEventListener('appinstalled', () => $('#btn-install').classList.add('hidden'));

// Service worker (hors ligne). Il ne touche JAMAIS aux voix ni aux enregistrements.
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
requestPersistence();
applyStatic();
show(location.hash.slice(1) || 'gen');

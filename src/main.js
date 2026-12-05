import './style.css';
import { $, $$ } from './lib/util.js';
import { requestPersistence } from './db.js';

const views = {
  gen: () => import('./ui/generator.js'),
  dict: () => import('./ui/dictionary.js'),
  studio: () => import('./ui/studio.js'),
  voices: () => import('./ui/voices.js'),
  more: () => import('./ui/more.js'),
};
let current = null;
let unmount = null;

async function show(tab) {
  if (!views[tab]) tab = 'gen';
  if (current === tab) return;
  try { unmount?.(); } catch { /* ignore */ }
  unmount = null; current = tab;
  $$('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const root = $('#view');
  root.innerHTML = '<p class="muted">…</p>';
  const mod = await views[tab]();
  if (current !== tab) return;
  root.innerHTML = '';
  unmount = (await mod.mount(root)) || null;
  window.scrollTo(0, 0);
  if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
}
window.vwaShow = show;

$$('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
window.addEventListener('hashchange', () => show(location.hash.slice(1)));

// Indicateur réseau
function net() {
  const c = $('#net'); const on = navigator.onLine;
  c.textContent = on ? 'An liy · en ligne' : 'Òf liy · hors ligne';
  c.className = 'chip ' + (on ? 'on' : 'off');
}
addEventListener('online', net); addEventListener('offline', net); net();

// Installation PWA
let deferred;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#btn-install').classList.remove('hidden'); });
$('#btn-install').addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt(); await deferred.userChoice; deferred = null; $('#btn-install').classList.add('hidden');
});
addEventListener('appinstalled', () => $('#btn-install').classList.add('hidden'));

// Service worker (hors ligne)
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
requestPersistence();
show(location.hash.slice(1) || 'gen');

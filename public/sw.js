/* Service worker Vwa Kreyòl.
   - APP    : pages/scripts/styles (cache « vwa-app-<version> », remplacé à chaque mise à jour de l'app).
   - RUNTIME: gros fichiers (ONNX Runtime, espeak-ng) dans « vwa-rt-v1 » : conservés tant que leur empreinte ne change pas.
   - VOIX   : cache « vwa-models-v1 » (modèle créole) — JAMAIS modifié ni supprimé par ce service worker.
   Les voix installées (IndexedDB) et les enregistrements ne sont jamais touchés par une mise à jour. */
const VERSION = '__VERSION__';
const FILES = __FILES__;     // [{u: url, h: empreinte, rt: true|false}]
const APP_CACHE = 'vwa-app-' + VERSION;
const RT_CACHE = 'vwa-rt-v1';
const MODEL_CACHE = 'vwa-models-v1';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP_CACHE), rt = await caches.open(RT_CACHE);
    const hashesRes = await rt.match('__hashes__');
    const hashes = hashesRes ? await hashesRes.json() : {};
    for (const f of FILES) {
      try {
        if (f.rt) {
          if (hashes[f.u] === f.h && (await rt.match(f.u))) continue;      // déjà en cache, identique : pas de retéléchargement
          await rt.add(new Request(f.u, { cache: 'reload' })); hashes[f.u] = f.h;
        } else await app.add(new Request(f.u, { cache: 'reload' }));
      } catch (err) { console.warn('precache', f.u, err); }
    }
    await rt.put('__hashes__', new Response(JSON.stringify(hashes)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vwa-app-') && k !== APP_CACHE) await caches.delete(k);   // seulement l'ancien cache d'APP
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;       // voix du catalogue (Hugging Face) : jamais interceptées
  e.respondWith((async () => {
    if (url.pathname.includes('/models/')) {
      const m = await (await caches.open(MODEL_CACHE)).match(req.url);
      return m || fetch(req);
    }
    const rtHit = await (await caches.open(RT_CACHE)).match(req, { ignoreSearch: true });
    if (rtHit && !url.pathname.endsWith('__hashes__')) return rtHit;
    if (!(await caches.has(APP_CACHE))) return fetch(req);   // ancien worker dont le cache a été supprimé par la mise à jour : ne pas le recréer
    const c = await caches.open(APP_CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const idxUrl = new URL('index.html', self.registration.scope).href;
    if (req.mode === 'navigate') { const idx = (await c.match(new URL('./', self.registration.scope).href)) || (await c.match(idxUrl)); if (idx) return idx; }
    try {
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      if (req.mode === 'navigate') { const idx = await c.match(idxUrl); if (idx) return idx; }
      throw err;
    }
  })());
});

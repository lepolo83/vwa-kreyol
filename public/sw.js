/* Service worker Vwa Kreyòl — app + runtime ONNX en précache ; modèles dans un cache séparé (jamais purgé). */
const VERSION = '__VERSION__';
const PRECACHE = '__PRECACHE__';
const APP_CACHE = 'vwa-app-' + VERSION;
const MODEL_CACHE = 'vwa-models-v1';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(APP_CACHE);
    // addAll en séquence légère pour ne pas saturer un téléphone
    for (const f of FILES) { try { await c.add(new Request(f, { cache: 'reload' })); } catch (err) { console.warn('precache', f, err); } }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vwa-app-') && k !== APP_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    if (url.pathname.includes('/models/')) {
      const m = await (await caches.open(MODEL_CACHE)).match(req.url);
      if (m) return m;
      return fetch(req);
    }
    const c = await caches.open(APP_CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const idx = await c.match(new URL('./', self.registration.scope).href) || await c.match(new URL('index.html', self.registration.scope).href); if (idx) return idx; }
    try {
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      if (req.mode === 'navigate') { const idx = await c.match(new URL('index.html', self.registration.scope).href); if (idx) return idx; }
      throw err;
    }
  })());
});

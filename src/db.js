// Stockage local (IndexedDB) : modèles importés, enregistrements, historique, réglages.
const DB_NAME = 'com.lepolo.vwakreyol';
const VERSION = 1;
const STORES = ['kv', 'voices', 'recs', 'history'];

let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
export const dbGet = (store, key) => tx(store, 'readonly', (s) => s.get(key));
export const dbSet = (store, key, val) => tx(store, 'readwrite', (s) => s.put(val, key));
export const dbDel = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));
export const dbClear = (store) => tx(store, 'readwrite', (s) => s.clear());
export const dbKeys = (store) => tx(store, 'readonly', (s) => s.getAllKeys());
export const dbAll = (store) => tx(store, 'readonly', (s) => s.getAll());
export async function dbEntries(store) {
  const [keys, vals] = await Promise.all([dbKeys(store), dbAll(store)]);
  return keys.map((k, i) => [k, vals[i]]);
}

// Réglages simples
export async function getSetting(key, def) {
  try { const v = await dbGet('kv', key); return v === undefined ? def : v; } catch { return def; }
}
export const setSetting = (key, val) => dbSet('kv', key, val);

export async function requestPersistence() {
  try { if (navigator.storage?.persist) return await navigator.storage.persist(); } catch { /* ignore */ }
  return false;
}

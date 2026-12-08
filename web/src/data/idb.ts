// Tiny IndexedDB key/value wrapper with an in-memory fallback.
const DB = 'pocketlog', STORE = 'kv';
let dbp: Promise<IDBDatabase | null> | null = null;
const mem = new Map<string, unknown>();

function open(): Promise<IDBDatabase | null> {
  if (!dbp) dbp = new Promise(res => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}
export async function kvGet<T>(k: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return mem.get(k) as T | undefined;
  return new Promise(res => { const r = db.transaction(STORE).objectStore(STORE).get(k); r.onsuccess = () => res(r.result as T); r.onerror = () => res(undefined); });
}
export async function kvSet(k: string, v: unknown): Promise<void> {
  const db = await open();
  if (!db) { mem.set(k, v); return; }
  return new Promise(res => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, k); t.oncomplete = () => res(); t.onerror = () => res(); });
}
export async function kvDel(k: string): Promise<void> {
  const db = await open();
  if (!db) { mem.delete(k); return; }
  return new Promise(res => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(k); t.oncomplete = () => res(); t.onerror = () => res(); });
}

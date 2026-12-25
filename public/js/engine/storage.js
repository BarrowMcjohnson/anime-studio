/* IndexedDB storage: imported models + saved projects. All calls are failure-tolerant (private mode etc.). */
const DB = 'anime-studio', VER = 1;
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('IndexedDB not available'));
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('models')) d.createObjectStore('models', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const tx = async (store, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode); const s = t.objectStore(store); const out = fn(s);
    t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
};
export const db = {
  put: (store, obj) => tx(store, 'readwrite', (s) => s.put(obj)),
  get: (store, id) => tx(store, 'readonly', (s) => s.get(id)),
  del: (store, id) => tx(store, 'readwrite', (s) => s.delete(id)),
  all: (store) => tx(store, 'readonly', (s) => s.getAll()),
};
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const ls = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

export const models = {
  list: async () => { try { return (await db.all('models')).map(({ buffer, ...m }) => m); } catch { return []; } },
  get: (id) => db.get('models', id),
  save: (m) => db.put('models', m),
  remove: (id) => db.del('models', id),
};
export const projects = {
  list: async () => { try { return (await db.all('projects')).sort((a, b) => b.updated - a.updated); } catch { return []; } },
  get: (id) => db.get('projects', id),
  save: (p) => db.put('projects', p),
  remove: (id) => db.del('projects', id),
};

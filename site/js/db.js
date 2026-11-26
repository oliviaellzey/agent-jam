// IndexedDB adapter for the store: one object store per table, keyed by id.

import { TABLES } from './store.js';

const NAME = 'pulse';
const VERSION = 1;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      for (const t of TABLES) if (!req.result.objectStoreNames.contains(t)) req.result.createObjectStore(t, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Close other Pulse tabs and reload'));
  });
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error || new Error('Save was cancelled (storage may be full)'));
});

export async function indexedDbAdapter() {
  const db = await open();
  return {
    async load() {
      const tx = db.transaction(TABLES, 'readonly');
      const out = {};
      await Promise.all(TABLES.map((t) => new Promise((resolve, reject) => {
        const r = tx.objectStore(t).getAll();
        r.onsuccess = () => { out[t] = r.result; resolve(); };
        r.onerror = () => reject(r.error);
      })));
      return out;
    },
    async put(table, row) {
      const tx = db.transaction(table, 'readwrite');
      tx.objectStore(table).put(row);
      await done(tx);
    },
    async del(table, id) {
      const tx = db.transaction(table, 'readwrite');
      tx.objectStore(table).delete(id);
      await done(tx);
    },
    async replaceAll(all) {
      const tx = db.transaction(TABLES, 'readwrite');
      for (const t of TABLES) {
        const s = tx.objectStore(t);
        s.clear();
        for (const row of all[t] || []) s.put(row);
      }
      await done(tx);
    },
  };
}

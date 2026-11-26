// The app's single store: opened once at start-up, then shared by every screen.

import { createStore, memoryAdapter } from './store.js';
import { indexedDbAdapter } from './db.js';
import { seedAll } from './seed.js';
import { migrateV1 } from './migrate.js';

export let store = null;
export let storageWarning = null;

const V1_KEY = 'pulse.v1';

export async function initData() {
  let adapter;
  try {
    adapter = await indexedDbAdapter();
  } catch (e) {
    console.warn('IndexedDB unavailable, using memory only', e);
    adapter = memoryAdapter();
    storageWarning = 'This browser is blocking storage, so nothing you log will be saved. Try leaving private browsing.';
  }
  store = createStore(adapter, { onError: (e) => { console.error(e); storageWarning = `Couldn't save: ${e.message}`; } });
  await store.load();

  // Move Pulse v1 data over once, then keep the old copy under a new name as a backup.
  let v1 = null;
  try { v1 = JSON.parse(localStorage.getItem(V1_KEY) || 'null'); } catch { v1 = null; }
  if (v1 && !store.setting('migrated_v1')) {
    const counts = migrateV1(store, v1);
    store.setSetting('migrated_v1', { at: new Date().toISOString(), counts });
    try { localStorage.setItem(`${V1_KEY}.backup`, localStorage.getItem(V1_KEY)); localStorage.removeItem(V1_KEY); } catch { /* fine */ }
  }
  seedAll(store);
  // Fuel goals update: add carbs/fat/fiber goals, and move protein from the old 120 g default to 110 g.
  if (!store.setting('fuel_goals_v2')) {
    const p = store.profile();
    store.update('profile', p.id, p.protein_g === 120 ? { protein_g: 110 } : {});
    store.setSetting('fuel_goals_v2', true);
  }
  await store.flush();

  // Ask the browser not to clear Pulse's data when space runs low.
  try { await navigator.storage?.persist?.(); } catch { /* optional */ }
  return store;
}

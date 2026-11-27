import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

// Someone who used an earlier version: their saved profile lacks newer goals.
let t;
before(async () => { t = await setup(); });
after(() => t.close());

test('Today opens for an older saved profile missing newer goals', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#settings`);
  await p.waitForSelector('[data-inline-form=profile]');
  // Rewrite the stored profile as an older version would have saved it
  await p.evaluate(async () => {
    const { store } = await import('/js/data.js');
    await store.flush();
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('pulse');
      req.onsuccess = () => {
        const tx = req.result.transaction('profile', 'readwrite');
        const row = { id: 1, goal: 'general', weekly_target: 4, weight_unit: 'lb', distance_unit: 'mi', minutes_target: 150, water_oz: 84, protein_g: 110, calories_kcal: 2200, sleep_h: 7.5, theme: 'dark', show_streak: true, created_at: 'x', updated_at: 'x' };
        tx.objectStore('profile').put(row);
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
  await p.goto(`${t.url}/#today`);
  await p.reload();
  await p.waitForSelector('[data-dashboard]');
  assert.match(await p.textContent('[data-row=steps] .val'), /10,000/);
  assert.deepEqual(t.errors, []);
});

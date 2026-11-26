import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); });
after(() => t.close());

const tables = () => t.page.evaluate(async () => {
  const { store } = await import('/js/data.js');
  return { exercises: store.t.exercises.length, templates: store.t.templates.length, workouts: store.t.workouts.length, water: store.t.water, profile: store.profile(), migrated: store.setting('migrated_v1') };
});

test('first visit seeds the library into IndexedDB, and a reload keeps it without duplicates', async () => {
  await t.page.goto(`${t.url}/`);
  await t.page.waitForFunction(() => !document.querySelector('#view [aria-busy]'));
  const first = await tables();
  assert.ok(first.exercises > 40);
  assert.equal(first.templates, 5);
  await t.page.reload();
  await t.page.waitForFunction(() => !document.querySelector('#view [aria-busy]'));
  const again = await tables();
  assert.equal(again.exercises, first.exercises);
  assert.equal(again.templates, first.templates);
  assert.deepEqual(t.errors, []);
});

test('v1 data in localStorage is moved over once and kept as a backup', async () => {
  await t.page.evaluate(async () => {
    await new Promise((r) => { const q = indexedDB.deleteDatabase('pulse'); q.onsuccess = q.onerror = q.onblocked = () => r(); });
    localStorage.setItem('pulse.v1', JSON.stringify({ version: 2, goals: { workoutsPerWeek: 5, waterOz: 90 }, workouts: [{ id: 'x', date: '2026-11-20', type: 'run', title: 'Run', durationMin: 30, distanceKm: 5 }], water: { '2026-11-20': 40 }, meals: [], sleep: {}, checkins: {} }));
  });
  await t.page.reload();
  await t.page.waitForFunction(() => !document.querySelector('#view [aria-busy]'));
  const d = await tables();
  assert.equal(d.workouts, 1);
  assert.equal(d.profile.weekly_target, 5);
  assert.equal(d.profile.water_oz, 90);
  assert.equal(d.water[0].oz, 40);
  assert.ok(d.migrated);
  const ls = await t.page.evaluate(() => [localStorage.getItem('pulse.v1'), Boolean(localStorage.getItem('pulse.v1.backup'))]);
  assert.deepEqual(ls, [null, true]);
  await t.page.reload();
  await t.page.waitForFunction(() => !document.querySelector('#view [aria-busy]'));
  assert.equal((await tables()).workouts, 1);
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#settings`); await t.page.waitForSelector('[data-action=data-export-json]'); });
after(() => t.close());
const tables = () => t.page.evaluate(async () => { const { store } = await import('/js/data.js'); await store.flush(); return JSON.parse(JSON.stringify(store.t)); });

test('load sample data, export JSON, delete everything, import: identical data', async () => {
  const p = t.page;
  await p.click('[data-action=data-demo]');
  await p.waitForSelector('text=Sample data loaded');
  // add a couple of edge cases: notes with commas/quotes, measurements json
  await p.evaluate(async () => {
    const { store } = await import('/js/data.js');
    const strength = store.t.workouts.find((w) => store.t.workout_exercises.some((we) => we.workout_id === w.id));
    store.update('workouts', strength.id, { notes: 'Felt "great", PR day' });
    store.upsertByDate('body_metrics', '2026-01-05', { waist_cm: 86, other_json: { hips: 98 } });
    await store.flush();
  });
  const before = await tables();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-action=data-export-json]')]);
  const file = await dl.path();
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(json.app, 'pulse');
  await p.click('[data-action=data-reset]');
  await p.waitForSelector('text=All data deleted');
  assert.equal((await tables()).workouts.length, 0);
  await p.setInputFiles('[data-import-file]', file);
  await p.waitForSelector('text=Backup restored');
  const after = await tables();
  for (const name of Object.keys(before)) assert.deepEqual(after[name], before[name], name);
  // and it survives a reload (written to IndexedDB, not just memory)
  await p.reload();
  await p.waitForSelector('[data-action=data-export-json]');
  const reloaded = await tables();
  assert.equal(reloaded.sets.length, before.sets.length);
  assert.deepEqual(reloaded.body_metrics, before.body_metrics);
});

test('a bad file is refused and changes nothing', async () => {
  const p = t.page;
  const n = (await tables()).workouts.length;
  const bad = '/tmp/claude-0/pulse-bad.json';
  fs.writeFileSync(bad, JSON.stringify({ app: 'pulse', tables: { workouts: [{ id: 1, date: 'not a date' }] } }));
  await p.setInputFiles('[data-import-file]', bad);
  await p.waitForSelector('text=Import failed');
  assert.equal((await tables()).workouts.length, n);
});

test('CSV export downloads a spreadsheet per kind of data', async () => {
  const p = t.page;
  await p.click('[data-action=data-export-csv]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#sheet [data-file="pulse-strength-sets.csv"]')]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  const sets = (await tables()).sets.length;
  assert.equal(text.trim().split('\r\n').length - 1, sets);
  assert.match(text, /"Felt ""great"", PR day"/);
  assert.deepEqual(t.errors, []);
});

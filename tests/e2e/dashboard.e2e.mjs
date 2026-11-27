import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#today`); await t.page.waitForSelector('[data-dashboard]'); });
after(() => t.close());

test('empty dashboard explains what to log first', async () => {
  assert.ok(await t.page.isVisible('text=Welcome to Pulse!'));
  assert.ok(await t.page.isVisible('text=No new records in the last 4 weeks'));
});

test('dashboard loads in under 1 second with 2 years of data', async () => {
  const p = t.page;
  const n = await p.evaluate(async () => {
    const { store } = await import('/js/data.js');
    const { loadDemoData } = await import('/js/demo.js');
    const c = loadDemoData(store, { weeks: 104 });
    await store.flush();
    return { workouts: c, sets: store.t.sets.length };
  });
  assert.ok(n.workouts > 400, JSON.stringify(n));
  // measure a cold start: reload and time until the dashboard is drawn
  await p.reload();
  await p.waitForSelector('[data-dashboard] .stats');
  const ms = await p.evaluate(() => performance.now());
  // and a warm re-render
  const render = await p.evaluate(async () => {
    const { render } = await import('/js/app.js');
    const s = performance.now(); render(); return performance.now() - s;
  });
  console.log(`  cold load ${Math.round(ms)} ms, re-render ${Math.round(render)} ms, ${n.workouts} workouts, ${n.sets} sets`);
  assert.ok(ms < 1000, `cold load took ${ms} ms`);
  assert.ok(render < 300, `re-render took ${render} ms`);
});

test('cards show this week vs target, volume, effort, weight trend, records and goals', async () => {
  const p = t.page;
  for (const k of ['Workouts', 'Volume', 'Avg effort', 'Minutes', 'Steps', 'Weight · 7-day avg', "Last night's sleep"]) {
    assert.ok(await p.isVisible(`.stat .k:text-is("${k}")`), k);
  }
  assert.ok(await p.isVisible('.stat .spark'));
  assert.ok(await p.locator('.list a[href^="#exercise/"]').count() >= 1, 'latest records listed');
  // water quick add updates the row
  const before = await p.textContent('[data-row=water] .val');
  await p.click('[data-row=water] [data-action=water]');
  assert.notEqual(await p.textContent('[data-row=water] .val'), before);
  await p.click('[data-action=how-points]');
  assert.ok(await p.isVisible('#sheet >> text=Reach 80%'));
  assert.deepEqual(t.errors, []);
});

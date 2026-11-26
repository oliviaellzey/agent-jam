import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
before(async () => {
  t = await setup();
  await t.page.goto(`${t.url}/#recover/weight`);
  await t.page.waitForSelector('[data-inline-form=weight]');
});
after(() => t.close());

test('add weigh-ins (lb) with gaps: the 7-day average line renders and skips missing days', async () => {
  const p = t.page;
  for (const [n, lb] of [[20, 180], [13, 178], [12, 177], [3, 176], [1, 175]]) {
    await p.fill('[data-inline-form=weight] input[name=date]', day(n));
    await p.fill('[data-inline-form=weight] input[name=weight]', String(lb));
    await p.click('[data-inline-form=weight] button');
  }
  const rows = await p.evaluate(async () => { const { store } = await import('/js/data.js'); return store.t.body_metrics.length; });
  assert.equal(rows, 5);
  await p.waitForSelector('#chart-weight svg');
  assert.ok(await p.isVisible('#chart-weight .legend >> text=7-day average'));
  assert.equal(await p.locator('#chart-weight path[stroke="var(--c-weight)"]').count(), 1);
  // the average for the latest day only uses days 1 and 3 ago (175, 176) → 175.5
  assert.match(await p.textContent('.big-num'), /175\.5/);
  // table view lists every point
  await p.click('#chart-weight summary');
  assert.equal(await p.locator('#chart-weight table tbody tr').count(), 5);
  // range toggle: 4 weeks shows all; switch and back without errors
  await p.click('[data-action=recover-range][data-weeks="4"]');
  await p.click('[data-action=recover-range][data-weeks="52"]');
  assert.ok(await p.isVisible('#chart-weight svg'));
});

test('same-day weigh-in replaces, edit and delete work; no measurements section', async () => {
  assert.equal(await t.page.locator('.subtabs a:has-text("Measurements")').count(), 0);
  const p = t.page;
  await p.fill('[data-inline-form=weight] input[name=date]', day(1));
  await p.fill('[data-inline-form=weight] input[name=weight]', '174');
  await p.click('[data-inline-form=weight] button');
  let n = await p.evaluate(async () => (await import('/js/data.js')).store.t.body_metrics.length);
  assert.equal(n, 5);
  await p.click('[data-action=body-edit] >> nth=0');
  await p.fill('#sheet input[name=weight]', '173');
  await p.click('#sheet button:has-text("Save")');
  assert.ok(await p.isVisible('.list >> text=173 lb'));
  await p.click('[data-action=body-edit] >> nth=0');
  await p.click('#sheet [data-action=body-delete]');
  n = await p.evaluate(async () => (await import('/js/data.js')).store.t.body_metrics.length);
  assert.equal(n, 4);
  assert.deepEqual(t.errors, []);
});

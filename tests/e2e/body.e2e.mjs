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

test('same-day weigh-in replaces, edit and delete work', async () => {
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
});

test('measurements: optional fields, stored in cm, shown in inches', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#recover/measure`);
  await p.waitForSelector('[data-inline-form=measure]');
  await p.click('[data-inline-form=measure] button');
  assert.match(await p.textContent('.form-error'), /at least one/);
  await p.fill('[data-inline-form=measure] input[name=date]', day(10));
  await p.fill('[data-inline-form=measure] input[name=waist_cm]', '34');
  await p.fill('[data-inline-form=measure] input[name=arm]', '14');
  await p.click('[data-inline-form=measure] button');
  await p.fill('[data-inline-form=measure] input[name=date]', day(2));
  await p.fill('[data-inline-form=measure] input[name=waist_cm]', '33.5');
  await p.click('[data-inline-form=measure] button');
  const b = await p.evaluate(async () => (await import('/js/data.js')).store.t.body_metrics.filter((r) => r.waist_cm != null).sort((x, y) => x.date.localeCompare(y.date)));
  assert.equal(b.length, 2);
  assert.ok(Math.abs(b[0].waist_cm - 86.36) < 0.01);
  assert.ok(Math.abs(b[0].other_json.arm - 35.6) < 0.01);
  assert.ok(await p.isVisible('#chart-measure svg'));
  assert.ok(await p.isVisible('.list >> text=Waist 33.5 in'));
  await p.click('[data-action=measure-key][data-key=arm]');
  assert.ok(await p.isVisible('#chart-measure svg'));
  assert.deepEqual(t.errors, []);
});

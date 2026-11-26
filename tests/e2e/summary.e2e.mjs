import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => {
  t = await setup();
  await t.page.goto(`${t.url}/#today`);
  await t.page.waitForSelector('[data-dashboard]');
  await t.page.evaluate(async () => { const { store } = await import('/js/data.js'); const { loadDemoData } = await import('/js/demo.js'); loadDemoData(store, { weeks: 8 }); await store.flush(); });
});
after(() => t.close());

test('weekly recap: compares with the prior week, navigates weeks, matches the calculation module', async () => {
  const p = t.page;
  await p.click('a[href="#summary"]');
  await p.waitForSelector('.week-pick');
  assert.ok(await p.isVisible('text=This week so far'));
  await p.click('a[aria-label="Previous week"]');
  await p.waitForSelector('text=Last week');
  const expected = await p.evaluate(async () => {
    const { store } = await import('/js/data.js');
    const { weekStats } = await import('/js/calc.js');
    const { weekStart, addDays, today } = await import('/js/dates.js');
    const s = addDays(weekStart(today()), -7);
    return weekStats(store.t, s, store.profile().weekly_target).workouts;
  });
  assert.match(await p.textContent('table.recap tr:has-text("Workouts") td'), new RegExp(`^${expected} / `));
  assert.ok(await p.locator('ul.tips li').count() >= 1, 'has suggestions');
  assert.ok(await p.locator('.list li').count() >= 1, 'lists the week\'s workouts');
  await p.click('a[aria-label="Next week"]');
  await p.waitForSelector('text=This week so far');
  assert.deepEqual(t.errors, []);
});

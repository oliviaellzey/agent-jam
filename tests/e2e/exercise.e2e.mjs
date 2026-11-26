import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => {
  t = await setup();
  await t.page.goto(`${t.url}/#train`);
  await t.page.waitForSelector('[data-action=cardio-new]');
  await t.page.evaluate(async () => {
    const { store } = await import('/js/data.js');
    const { loadDemoData } = await import('/js/demo.js');
    loadDemoData(store, { weeks: 16 });
    await store.flush();
  });
});
after(() => t.close());

test('exercise list and detail: PRs on the page match the calculation module', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#exercise`);
  await p.waitForSelector('.list');
  assert.ok(await p.locator('.list li').count() >= 10);
  await p.click('.list a:has-text("Bench Press")');
  await p.waitForSelector('#chart-ex svg');
  const expected = await p.evaluate(async () => {
    const { store } = await import('/js/data.js');
    const { setsForExercise } = await import('/js/queries.js');
    const { personalRecords } = await import('/js/calc.js');
    const { units } = await import('/js/fmt.js');
    const id = store.t.exercises.find((e) => e.name === 'Bench Press').id;
    const pr = personalRecords(setsForExercise(store, id));
    const u = units(store.profile());
    return { e1rm: String(u.weight(pr.bestE1rm.value)), heaviest: String(u.weight(pr.heaviest.weight_kg)), r5: String(u.weight(pr.byReps[5].weight_kg)) };
  });
  assert.match(await p.textContent('.stat:has-text("Best est. 1RM") .v'), new RegExp(`^${expected.e1rm.replace('.', '\\.')}`));
  assert.match(await p.textContent('.stat:has-text("Heaviest set") .v'), new RegExp(`^${expected.heaviest.replace('.', '\\.')}`));
  const row5 = await p.locator('.pr-table tr:has(td:text-is("5")) td').nth(1).textContent();
  assert.equal(row5, expected.r5);
  // each chart type renders
  await p.click('[data-action=ex-metric][data-value=best]');
  assert.ok(await p.isVisible('#chart-ex svg path'));
  await p.click('[data-action=ex-metric][data-value=volume]');
  assert.ok(await p.locator('#chart-ex .bar-g path').count() > 5);
  await p.click('[data-action=ex-weeks][data-value="0"]');
  assert.ok(await p.isVisible('#chart-ex svg'));
  // history links to the workout
  await p.click('.list a.rowlink >> nth=0');
  await p.waitForSelector('.ex-card');
  assert.deepEqual(t.errors, []);
});

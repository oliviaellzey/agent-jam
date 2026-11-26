import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#train`); await t.page.waitForSelector('[data-action=cardio-new]'); });
after(() => t.close());
const tables = () => t.page.evaluate(async () => { const { store } = await import('/js/data.js'); await store.flush(); return { w: store.t.workouts, c: store.t.cardio }; });

test('the Strava box appears once the site knows Strava isn\'t set up', async () => {
  await t.page.waitForSelector('.card:has(h3:has-text("Strava")) >> text=Not set up');
});

test('log cardio with distance in miles, then it shows in History and Train', async () => {
  const p = t.page;
  await p.click('[data-action=cardio-new]');
  await p.click('#sheet label.seg:has(input[value=run])');
  await p.fill('#sheet input[name=duration_min]', '32');
  await p.fill('#sheet input[name=distance]', '3.1');
  await p.fill('#sheet input[name=avg_hr]', '152');
  await p.fill('#sheet input[name=rpe]', '6.5');
  await p.fill('#sheet input[name=name]', 'Easy run');
  await p.click('#sheet button:has-text("Save activity")');
  const d = await tables();
  assert.equal(d.c.length, 1);
  assert.ok(Math.abs(d.c[0].distance_km - 4.989) < 0.01);
  assert.equal(d.c[0].rpe, 6.5);
  assert.ok(await p.isVisible('.list >> text=Easy run'));
  assert.match(await p.textContent('.list li:has-text("Easy run")'), /3\.1 mi/);
});

test('both kinds appear in History, filters work, and each can be edited', async () => {
  const p = t.page;
  // a strength workout from a template, dated earlier
  await p.goto(`${t.url}/#log?template=1`);
  await p.waitForSelector('.ex-card');
  await p.fill('[data-log-meta=date]', '2026-11-02');
  const w = p.locator('[data-log-k=weight]'); const n = await w.count();
  for (let i = 0; i < n; i++) await w.nth(i).fill('100');
  await p.click('[data-action=log-finish]');
  await p.click('#sheet button:has-text("Save workout")');
  await p.waitForURL(/#today/);
  await p.goto(`${t.url}/#history`);
  await p.waitForSelector('[data-history-filters]');
  assert.equal(await p.locator('.list li:not(.month)').count(), 2);
  assert.ok(await p.isVisible('.list >> text=Full Body A'));
  assert.ok(await p.isVisible('.list >> text=Easy run'));
  // filter by exercise
  await p.selectOption('select[name=exerciseId]', { label: 'Back Squat' });
  await p.waitForTimeout(100);
  assert.equal(await p.locator('.list li:not(.month)').count(), 1);
  // filter by date range that excludes it
  await p.fill('input[name=from]', '2026-11-10');
  await p.dispatchEvent('input[name=from]', 'change');
  await p.waitForTimeout(100);
  assert.ok(await p.isVisible('text=No workouts match'));
  await p.click('[data-action=history-clear]');
  assert.equal(await p.locator('.list li:not(.month)').count(), 2);
  // edit the cardio one
  await p.click('.list button:has-text("Easy run")');
  await p.fill('#sheet input[name=duration_min]', '35');
  await p.click('#sheet button:has-text("Save changes")');
  assert.equal((await tables()).c[0].duration_min, 35);
  // edit the strength one opens the log screen
  await p.click('.list button:has-text("Full Body A")');
  await p.waitForSelector('.ex-card');
  assert.equal(await p.textContent('.page-head h1'), 'Edit workout');
  assert.deepEqual(t.errors, []);
});

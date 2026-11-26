import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#train`); await t.page.waitForSelector('a[href="#log"]'); });
after(() => t.close());
const q = (fn, ...a) => t.page.evaluate(fn, ...a);
const data = () => q(async () => { const { store } = await import('/js/data.js'); await store.flush(); return { workouts: store.t.workouts, sets: store.t.sets, we: store.t.workout_exercises }; });

test('first session from a 5-exercise template, entering weights', async () => {
  const p = t.page;
  await p.click('a.chip:has-text("Leg Day")');
  await p.waitForSelector('.ex-card');
  assert.equal(await p.locator('.ex-card').count(), 5);
  // template prefilled target reps; enter a weight for every set
  const weights = p.locator('[data-log-k=weight]');
  const n = await weights.count();
  for (let i = 0; i < n; i++) await weights.nth(i).fill(String(100 + 10 * Math.floor(i / 3)));
  await p.click('[data-action=log-finish]');
  await p.click('#sheet button:has-text("Save workout")');
  await p.waitForURL(/#today/);
  const d = await data();
  assert.equal(d.workouts.length, 1);
  assert.equal(d.workouts[0].name, 'Leg Day');
  assert.equal(d.we.length, 5);
  assert.equal(d.sets.length, n);
});

test('repeating last session takes 4 taps and well under 60 seconds', async () => {
  const p = t.page;
  const started = Date.now();
  let taps = 0;
  await p.click('.tabs a[data-tab=train]'); taps++;
  await p.click('a:has-text("Repeat last")'); taps++;
  await p.waitForSelector('.ex-card');
  assert.equal(await p.locator('.ex-card').count(), 5);
  await p.click('[data-action=log-finish]'); taps++;
  await p.click('#sheet button:has-text("Save workout")'); taps++;
  await p.waitForURL(/#today/);
  const d = await data();
  assert.equal(d.workouts.length, 2);
  assert.equal(d.sets.length, d.sets.filter((s) => d.we.find((w) => w.id === s.workout_exercise_id).workout_id === d.workouts[0].id).length * 2);
  assert.ok(taps <= 4, `${taps} taps`);
  assert.ok(Date.now() - started < 60_000);
});

test('copy last, a draft survives a reload, and a set without reps is refused', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#log`);
  await p.waitForSelector('[data-action=log-add-ex]');
  await p.click('[data-action=log-add-ex]');
  await p.fill('#ex-search', 'back squat');
  await p.click('#ex-results [data-action=log-pick-ex] >> nth=0');
  await p.waitForSelector('.ex-card');
  assert.match(await p.textContent('.ex-card .hint'), /Last ·/);
  await p.click('[data-action=log-copy-last]');
  assert.equal(await p.locator('.set-row').count(), 5); // Leg Day had 5 × 5 squats
  await p.locator('[data-log-k=rpe]').first().fill('8.5');
  await p.fill('[data-log-meta=name]', 'Squat focus');
  // close the tab mid-workout (reload) and come back
  await p.reload();
  await p.waitForSelector('.ex-card');
  assert.equal(await p.inputValue('[data-log-meta=name]'), 'Squat focus');
  assert.equal(await p.locator('[data-log-k=rpe]').first().inputValue(), '8.5');
  // add a set with a weight but no reps → clear message, nothing saved
  await p.click('[data-action=log-add-set]');
  await p.locator('[data-log-k=reps]').last().fill('');
  await p.locator('[data-log-k=weight]').last().fill('225');
  await p.click('[data-action=log-finish]');
  await p.click('#sheet button:has-text("Save workout")');
  assert.match(await p.textContent('#sheet .form-error'), /set 6: enter the reps/);
  await p.click('#sheet [data-action=close-sheet]');
  await p.click('.set-row:last-child [data-action=log-del-set]');
  await p.click('[data-action=log-finish]');
  await p.click('#sheet button:has-text("Save workout")');
  await p.waitForURL(/#today/);
  const d = await data();
  const w = d.workouts.find((x) => x.name === 'Squat focus');
  assert.ok(w);
  const draft = await q(() => localStorage.getItem('pulse.draft'));
  assert.equal(draft, null);
});

test('edit a workout, then delete it', async () => {
  const p = t.page;
  const id = (await data()).workouts.find((x) => x.name === 'Squat focus').id;
  await p.goto(`${t.url}/#log/${id}`);
  await p.waitForSelector('.ex-card');
  assert.equal(await p.textContent('.page-head h1'), 'Edit workout');
  await p.locator('[data-log-k=reps]').first().fill('3');
  await p.click('[data-action=log-finish]');
  await p.click('#sheet button:has-text("Save changes")');
  await p.waitForURL(/#history/);
  let d = await data();
  const we = d.we.find((x) => x.workout_id === id);
  assert.equal(d.sets.find((s) => s.workout_exercise_id === we.id && s.set_number === 1).reps, 3);
  await p.goto(`${t.url}/#log/${id}`);
  await p.waitForSelector('.ex-card');
  await p.click('[data-action=log-finish]');
  await p.click('#sheet [data-action=log-delete]');
  await p.waitForURL(/#history/);
  d = await data();
  assert.equal(d.workouts.some((x) => x.id === id), false);
  assert.deepEqual(t.errors, []);
});

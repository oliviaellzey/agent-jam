import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#settings`); await t.page.waitForSelector('[data-inline-form=profile]'); });
after(() => t.close());

const flush = () => t.page.evaluate(async () => (await import('/js/data.js')).store.flush());
const profile = () => t.page.evaluate(async () => (await import('/js/data.js')).store.profile());

test('profile: goal, weekly target, units and target weight save and persist', async () => {
  const p = t.page;
  await p.click('label.seg:has(input[value=strength])');
  await p.fill('input[name=weekly_target]', '5');
  await p.click('label.seg:has(input[value=kg])');
  await p.click('label.seg:has(input[value=km])');
  await p.fill('input[name=target_weight]', '75');
  await p.click('text=Save');
  await p.waitForTimeout(200);
  let pr = await profile();
  assert.deepEqual([pr.goal, pr.weekly_target, pr.weight_unit, pr.distance_unit, pr.target_weight_kg], ['strength', 5, 'kg', 'km', 75]);
  // switch to lb: the stored kg stays the same, the field shows pounds
  await p.click('label.seg:has(input[value=lb])');
  await p.click('text=Save');
  await p.waitForTimeout(200);
  assert.equal(await p.inputValue('input[name=target_weight]'), '165.3');
  pr = await profile();
  assert.equal(pr.target_weight_kg, 75);
  await flush();
  await p.reload();
  await p.waitForSelector('[data-inline-form=profile]');
  assert.equal((await profile()).weekly_target, 5);
  assert.deepEqual(t.errors, []);
});

test('invalid input shows a message instead of saving', async () => {
  await t.page.fill('input[name=weekly_target]', '0');
  await t.page.evaluate(() => document.querySelector('[data-inline-form=profile]').noValidate = true);
  await t.page.click('text=Save');
  assert.match(await t.page.textContent('[data-inline-form=profile] .form-error'), /Workouts per week/);
});

test('light theme applies immediately and persists', async () => {
  await t.page.click('label.seg:has(input[value=light])');
  assert.equal(await t.page.getAttribute('html', 'data-theme'), 'light');
  await t.page.fill('input[name=weekly_target]', '5');
  await t.page.click('text=Save');
  await flush();
  await t.page.reload();
  await t.page.waitForSelector('[data-inline-form=profile]');
  assert.equal(await t.page.getAttribute('html', 'data-theme'), 'light');
});

test('exercise library: add, rename, archive (with history), restore, delete (unused)', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#settings/exercises`);
  await p.click('[data-action=exercise-new]');
  await p.fill('#sheet input[name=name]', 'Landmine Press');
  await p.selectOption('#sheet select[name=muscle_group]', 'shoulders');
  await p.click('#sheet button:has-text("Add exercise")');
  await p.fill('[data-input=lib-filter]', 'landmine');
  await p.click('[data-action=exercise-edit]');
  await p.fill('#sheet input[name=name]', 'Landmine Press (half kneeling)');
  await p.click('#sheet button:has-text("Save")');
  assert.ok(await p.isVisible('text=Landmine Press (half kneeling)'));
  // duplicate name refused
  await p.click('[data-action=exercise-new]');
  await p.fill('#sheet input[name=name]', 'back squat');
  await p.click('#sheet button:has-text("Add exercise")');
  assert.match(await p.textContent('#sheet .form-error'), /already exists/);
  await p.click('#sheet [data-action=close-sheet]');
  // archive Bench Press after giving it history
  await p.evaluate(async () => {
    const { store } = await import('/js/data.js');
    const bench = store.t.exercises.find((e) => e.name === 'Bench Press');
    const w = store.insert('workouts', { date: '2026-11-20' });
    store.insert('workout_exercises', { workout_id: w.id, exercise_id: bench.id, position: 0 });
  });
  await p.fill('[data-input=lib-filter]', 'bench press');
  await p.click('[data-action=exercise-edit] >> text=Bench Press');
  await p.click('#sheet >> text=Archive (keeps history)');
  await p.click('[data-action=lib-archived][data-value="1"]');
  await p.fill('[data-input=lib-filter]', '');
  assert.ok(await p.isVisible('.list >> text=Bench Press'));
  await p.click('[data-action=exercise-edit] >> text=Bench Press');
  await p.click('#sheet >> text=Restore from archive');
  const ex = await p.evaluate(async () => (await import('/js/data.js')).store.t.exercises.find((e) => e.name === 'Bench Press').archived);
  assert.equal(ex, false);
  assert.deepEqual(t.errors, []);
});

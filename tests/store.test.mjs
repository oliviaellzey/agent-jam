import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryAdapter, DEFAULT_PROFILE } from '../site/js/store.js';
import { seedAll, EXERCISES, TEMPLATES } from '../site/js/seed.js';
import { migrateV1 } from '../site/js/migrate.js';

const fresh = async (initial) => {
  const adapter = memoryAdapter(initial);
  const store = createStore(adapter, { onError: (e) => { throw e; } });
  await store.load();
  return { store, adapter };
};

test('a new store has one profile row with the defaults', async () => {
  const { store } = await fresh();
  assert.equal(store.t.profile.length, 1);
  assert.equal(store.profile().weight_unit, DEFAULT_PROFILE.weight_unit);
  assert.ok(store.profile().created_at && store.profile().updated_at);
});

test('seeding is repeatable and does not duplicate', async () => {
  const { store } = await fresh();
  const first = seedAll(store);
  assert.equal(first.exercises, EXERCISES.length);
  assert.equal(first.templates, TEMPLATES.length);
  const again = seedAll(store);
  assert.deepEqual(again, { exercises: 0, templates: 0 });
  // deleting a template doesn't make it come back
  store.remove('templates', store.t.templates[0].id);
  assert.equal(seedAll(store).templates, 0);
  // a renamed default exercise isn't re-added under its old name... but a removed unused one is
  const n = store.t.exercises.length;
  assert.equal(seedAll(store).exercises, 0);
  assert.equal(store.t.exercises.length, n);
});

test('data is saved through the adapter and reloads identically', async () => {
  const { store, adapter } = await fresh();
  seedAll(store);
  const w = store.insert('workouts', { date: '2026-11-20', name: 'Push' });
  const we = store.insert('workout_exercises', { workout_id: w.id, exercise_id: 1, position: 0 });
  store.insert('sets', { workout_exercise_id: we.id, set_number: 1, weight_kg: 60, reps: 5, rpe: 7.5 });
  await store.flush();
  const again = createStore(adapter);
  await again.load();
  assert.deepEqual(again.t.sets, store.t.sets);
  assert.equal(again.t.exercises.length, EXERCISES.length);
});

test('constraints from the PRD are enforced', async () => {
  const { store } = await fresh();
  const w = store.insert('workouts', { date: '2026-11-20' });
  const we = store.insert('workout_exercises', { workout_id: w.id, exercise_id: 1, position: 0 });
  const set = (f) => store.insert('sets', { workout_exercise_id: we.id, set_number: 1, weight_kg: 50, reps: 5, ...f });
  assert.throws(() => set({ reps: 0 }), /Reps/);
  assert.throws(() => set({ reps: 2.5 }), /whole number/);
  assert.throws(() => set({ weight_kg: -1 }), /Weight/);
  assert.throws(() => set({ rpe: 7.3 }), /steps of 0.5/);
  assert.throws(() => set({ rpe: 11 }), /RPE/);
  assert.ok(set({ rpe: 8.5 }));
  assert.ok(set({ weight_kg: 0 })); // bodyweight
  assert.throws(() => store.insert('recovery_logs', { date: '2026-11-20', sleep_hours: 25 }), /Sleep/);
  assert.throws(() => store.insert('recovery_logs', { date: '2026-11-20', feel_score: 6 }), /feel/);
  assert.throws(() => store.insert('workouts', { date: '2026-02-30' }), /date/);
  assert.throws(() => store.insert('cardio', { workout_id: w.id, activity_type: 'ski', duration_min: 30 }), /activity/);
});

test('exercise names are unique, and deleting one with history archives it', async () => {
  const { store } = await fresh();
  const a = store.insert('exercises', { name: 'Zercher Squat', muscle_group: 'legs', type: 'strength' });
  assert.throws(() => store.insert('exercises', { name: 'zercher squat', muscle_group: 'legs', type: 'strength' }), /already exists/);
  const w = store.insert('workouts', { date: '2026-11-20' });
  store.insert('workout_exercises', { workout_id: w.id, exercise_id: a.id, position: 0 });
  assert.equal(store.remove('exercises', a.id), 'archived');
  assert.equal(store.get('exercises', a.id).archived, true);
  const b = store.insert('exercises', { name: 'Unused', muscle_group: 'core', type: 'strength' });
  assert.equal(store.remove('exercises', b.id), 'deleted');
  assert.equal(store.get('exercises', b.id), null);
});

test('deleting a workout removes its exercises, sets and cardio', async () => {
  const { store } = await fresh();
  const w = store.insert('workouts', { date: '2026-11-20' });
  const we = store.insert('workout_exercises', { workout_id: w.id, exercise_id: 1, position: 0 });
  store.insert('sets', { workout_exercise_id: we.id, set_number: 1, weight_kg: 50, reps: 5 });
  store.insert('cardio', { workout_id: w.id, activity_type: 'run', duration_min: 20 });
  store.remove('workouts', w.id);
  assert.equal(store.t.workout_exercises.length + store.t.sets.length + store.t.cardio.length, 0);
});

test('one row per date for body, recovery and water; upsert merges', async () => {
  const { store } = await fresh();
  store.upsertByDate('body_metrics', '2026-11-20', { weight_kg: 80 });
  store.upsertByDate('body_metrics', '2026-11-20', { waist_cm: 85 });
  assert.equal(store.t.body_metrics.length, 1);
  assert.equal(store.t.body_metrics[0].weight_kg, 80);
  assert.equal(store.t.body_metrics[0].waist_cm, 85);
  assert.throws(() => store.insert('body_metrics', { date: '2026-11-20', weight_kg: 81 }), /already/);
});

test('export then restore into a fresh store reproduces everything', async () => {
  const { store } = await fresh();
  seedAll(store);
  const w = store.insert('workouts', { date: '2026-11-20', name: 'Legs', overall_rpe: 8 });
  const we = store.insert('workout_exercises', { workout_id: w.id, exercise_id: 1, position: 0 });
  store.insert('sets', { workout_exercise_id: we.id, set_number: 1, weight_kg: 100, reps: 5 });
  store.upsertByDate('recovery_logs', '2026-11-20', { sleep_hours: 7.5, hrv_ms: 55 });
  const dump = JSON.parse(JSON.stringify(store.dump()));
  const other = (await fresh()).store;
  await other.restore(dump);
  for (const name of Object.keys(store.t)) assert.deepEqual(other.t[name], store.t[name], name);
  await assert.rejects(() => other.restore({ app: 'nope' }), /isn't a Pulse export/);
  const bad = structuredClone(dump); bad.tables.sets[0].reps = 0;
  await assert.rejects(() => other.restore(bad), /sets row 1/);
  assert.equal(other.t.sets[0].reps, 5); // unchanged after a failed restore
});

test('v1 data moves over: workouts, cardio, meals, water (ml or oz), sleep, goals', async () => {
  const { store } = await fresh();
  seedAll(store);
  const counts = migrateV1(store, {
    version: 1,
    goals: { workoutsPerWeek: 5, minutesPerWeek: 200, waterMl: 2500, proteinG: 140, caloriesKcal: 2400, sleepH: 8 },
    workouts: [
      { id: 'a', date: '2026-11-18', type: 'run', title: 'Morning Run', durationMin: 30, distanceKm: 5, stravaId: '77' },
      { id: 'b', date: '2026-11-19', type: 'strength', title: 'Full body 30', durationMin: 32, notes: '5/7 exercises done' },
      { id: 'c', date: 'bad-date', type: 'run', durationMin: 10 },
    ],
    meals: [{ id: 'm', date: '2026-11-19', name: 'Oats', kcal: 400, proteinG: 20, slot: 'Breakfast' }],
    water: { '2026-11-19': 1500 },
    sleep: { '2026-11-19': { hours: 7.25, quality: 4 } },
    checkins: { '2026-11-19': { energy: 4, soreness: 2 } },
    strava: { lastSync: '2026-11-19T10:00:00Z', lastActivityDate: '2026-11-18' },
  });
  assert.deepEqual(counts, { workouts: 2, meals: 1, water: 1, sleep: 1 });
  const p = store.profile();
  assert.equal(p.weekly_target, 5);
  assert.equal(p.water_oz, 84);
  assert.equal(store.t.cardio.length, 1);
  assert.equal(store.t.cardio[0].activity_type, 'run');
  assert.equal(store.t.workouts[0].strava_id, '77');
  assert.equal(store.t.water[0].oz, 51);
  assert.equal(store.t.recovery_logs[0].sleep_hours, 7.25);
  assert.equal(store.t.recovery_logs[0].feel_score, 4);
  assert.equal(store.setting('strava_last_activity_date'), '2026-11-18');
  const s2 = (await fresh()).store;
  migrateV1(s2, { version: 2, water: { '2026-11-19': 64 } });
  assert.equal(s2.t.water[0].oz, 64);
});

test('fuel goals: new profile fields default for older saves; meals keep macros and source', async () => {
  const { store } = await fresh({ profile: [{ id: 1, goal: 'general', weekly_target: 4, weight_unit: 'lb', distance_unit: 'mi', minutes_target: 150, water_oz: 84, protein_g: 120, calories_kcal: 2200, sleep_h: 7.5, created_at: 'x', updated_at: 'x' }] });
  const p = store.update('profile', 1, {});
  assert.deepEqual([p.carbs_g, p.fat_g, p.fiber_g, p.protein_g], [275, 73, 25, 120]);
  const m = store.insert('meals', { date: '2026-11-20', name: 'Bowl', kcal: 600, protein_g: 40, carbs_g: 70, fat_g: 15, fiber_g: 9, source: 'ai', description: 'rice, chicken, broccoli' });
  assert.deepEqual([m.carbs_g, m.fat_g, m.fiber_g, m.source], [70, 15, 9, 'ai']);
  assert.equal(store.insert('meals', { date: '2026-11-20', name: 'Apple' }).source, 'manual');
  assert.throws(() => store.insert('meals', { date: '2026-11-20', name: 'X', fiber_g: -1 }), /Fiber/);
});

test('a profile saved before newer goals existed loads with their defaults filled in', async () => {
  const old = { id: 1, goal: 'general', weekly_target: 4, weight_unit: 'lb', distance_unit: 'mi', minutes_target: 150, water_oz: 84, protein_g: 110, calories_kcal: 2200, sleep_h: 7.5, theme: 'dark', show_streak: true, created_at: 'x', updated_at: 'x' };
  const { store, adapter } = await fresh({ profile: [old] });
  const p = store.profile();
  assert.equal(p.steps_goal, 10000);
  assert.equal(p.carbs_g, 275);
  assert.equal(p.weekly_target, 4); // existing values kept
  await store.flush();
  assert.equal(adapter.data.profile[0].steps_goal, 10000); // and saved
});

test('profile() never returns a missing goal, even before the saved row is updated', async () => {
  const { store } = await fresh();
  delete store.t.profile[0].steps_goal; // simulate an in-memory row from an older version
  assert.equal(store.profile().steps_goal, 10000);
});

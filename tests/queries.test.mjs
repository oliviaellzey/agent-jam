import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryAdapter } from '../site/js/store.js';
import { seedAll } from '../site/js/seed.js';
import { saveStrengthWorkout, lastSession, lastStrengthWorkout, workoutDetail, historyList, templateDetail, setsForExercise } from '../site/js/queries.js';

const LB = 0.45359237;
const toKgLb = (v) => v * LB;
const fresh = async () => { const s = createStore(memoryAdapter(), { onError: (e) => { throw e; } }); await s.load(); seedAll(s); return s; };
const exId = (s, name) => s.t.exercises.find((e) => e.name === name).id;
const draftOf = (s, date, items, extra = {}) => ({ date, exercises: items.map(([name, sets]) => ({ exercise_id: exId(s, name), sets: sets.map(([weight, reps, rpe = '']) => ({ weight, reps, rpe })) })), ...extra });

test('save a strength workout with sets and RPE; empty rows are ignored', async () => {
  const s = await fresh();
  const { workout } = saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Bench Press', [['135', '5', '7'], ['135', '5', '8.5'], ['', '', '']]], ['Pull-Up', [['0', '8']]]], { name: 'Push', overall_rpe: '8' }), toKgLb);
  const d = workoutDetail(s, workout.id);
  assert.equal(d.name, 'Push');
  assert.equal(d.overall_rpe, 8);
  assert.equal(d.exercises.length, 2);
  assert.equal(d.exercises[0].exercise.name, 'Bench Press');
  assert.equal(d.exercises[0].sets.length, 2);
  assert.equal(d.exercises[0].sets[1].rpe, 8.5);
  assert.ok(Math.abs(d.exercises[0].sets[0].weight_kg - 61.235) < 0.001);
  assert.equal(d.exercises[1].sets[0].weight_kg, 0);
});

test('bad rows are refused before anything is saved', async () => {
  const s = await fresh();
  const n = s.t.workouts.length;
  assert.throws(() => saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Bench Press', [['135', '']]]]), toKgLb), /enter the reps/);
  assert.throws(() => saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Bench Press', [['135', '0']]]]), toKgLb), /1 or more/);
  assert.throws(() => saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Bench Press', [['135', '5', '7.2']]]]), toKgLb), /steps of 0.5/);
  assert.throws(() => saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Bench Press', [['', '', '']]]]), toKgLb), /at least one set/);
  assert.equal(s.t.workouts.length, n);
});

test('last session lookup and editing replaces sets', async () => {
  const s = await fresh();
  saveStrengthWorkout(s, draftOf(s, '2026-11-09', [['Back Squat', [['185', '5'], ['185', '5']]]]), toKgLb);
  const { workout } = saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Back Squat', [['195', '5']]]]), toKgLb);
  const sq = exId(s, 'Back Squat');
  assert.equal(lastSession(s, sq).date, '2026-11-16');
  const before16 = lastSession(s, sq, { excludeWorkoutId: workout.id });
  assert.equal(before16.date, '2026-11-09');
  assert.equal(before16.sets.length, 2);
  assert.equal(lastSession(s, exId(s, 'Deadlift')), null);
  assert.equal(lastStrengthWorkout(s).id, workout.id);
  // edit: replace sets, keep id
  saveStrengthWorkout(s, { ...draftOf(s, '2026-11-16', [['Back Squat', [['200', '3'], ['200', '3'], ['200', '3']]]]), id: workout.id }, toKgLb);
  assert.equal(s.t.workouts.length, 2);
  assert.equal(workoutDetail(s, workout.id).exercises[0].sets.length, 3);
  assert.equal(setsForExercise(s, sq).length, 5);
});

test('records set in a workout are reported', async () => {
  const s = await fresh();
  saveStrengthWorkout(s, draftOf(s, '2026-11-09', [['Deadlift', [['225', '5']]]]), toKgLb);
  const first = saveStrengthWorkout(s, draftOf(s, '2026-11-10', [['Deadlift', [['225', '5']]]]), toKgLb);
  assert.deepEqual(first.prs, []);
  const { prs } = saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Deadlift', [['245', '5']]]]), toKgLb);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].exercise, 'Deadlift');
  assert.equal(prs[0].reps, 5);
});

test('history filters by date range and exercise; templates load in order', async () => {
  const s = await fresh();
  saveStrengthWorkout(s, draftOf(s, '2026-11-01', [['Bench Press', [['100', '5']]]]), toKgLb);
  saveStrengthWorkout(s, draftOf(s, '2026-11-10', [['Back Squat', [['100', '5']]]]), toKgLb);
  saveStrengthWorkout(s, draftOf(s, '2026-11-20', [['Bench Press', [['100', '5']]]]), toKgLb);
  assert.deepEqual(historyList(s).map((w) => w.date), ['2026-11-20', '2026-11-10', '2026-11-01']);
  assert.deepEqual(historyList(s, { from: '2026-11-05', to: '2026-11-15' }).map((w) => w.date), ['2026-11-10']);
  assert.deepEqual(historyList(s, { exerciseId: exId(s, 'Bench Press') }).map((w) => w.date), ['2026-11-20', '2026-11-01']);
  const tpl = templateDetail(s, s.t.templates[0].id);
  assert.equal(tpl.items[0].exercise.name, 'Back Squat');
  assert.equal(tpl.items[0].target_sets, 3);
});

import { saveCardio, workoutSummary, mergeStrava } from '../site/js/queries.js';

test('cardio: save, edit, and bad input leaves nothing behind', async () => {
  const s = await fresh();
  const w = saveCardio(s, { date: '2026-11-20', activity_type: 'run', duration_min: 32, distance_km: 5.2, avg_hr: 151, rpe: 6.5, name: 'Easy run' });
  assert.deepEqual(workoutSummary(s, w).kind, 'cardio');
  assert.equal(workoutSummary(s, w).cardio.distance_km, 5.2);
  saveCardio(s, { id: w.id, date: '2026-11-20', activity_type: 'bike', duration_min: 60, distance_km: 25, rpe: 7 });
  assert.equal(s.t.workouts.length, 1);
  assert.equal(s.t.cardio[0].activity_type, 'bike');
  assert.throws(() => saveCardio(s, { date: '2026-11-21', activity_type: 'run', duration_min: 0 }), /Duration/);
  assert.equal(s.t.workouts.length, 1);
  assert.throws(() => saveCardio(s, { date: '2026-11-21', activity_type: 'ski', duration_min: 30 }), /activity/);
  assert.equal(s.t.workouts.length, 1);
});

test('Strava merge: adds new, skips known, links to same-day logs', async () => {
  const s = await fresh();
  saveCardio(s, { date: '2026-11-18', activity_type: 'run', duration_min: 30 });
  saveStrengthWorkout(s, draftOf(s, '2026-11-19', [['Bench Press', [['100', '5']]]]), toKgLb);
  const acts = [
    { stravaId: '1', date: '2026-11-18', type: 'run', title: 'Morning Run', durationMin: 31, distanceKm: 5.1 },
    { stravaId: '2', date: '2026-11-19', type: 'strength', title: 'Weights', durationMin: 50 },
    { stravaId: '3', date: '2026-11-20', type: 'ride', title: 'Ride', durationMin: 60, distanceKm: 24, avgHr: 140 },
    { stravaId: '4', date: '2026-11-21', type: 'mobility', title: 'Yoga', durationMin: 20 },
  ];
  assert.deepEqual(mergeStrava(s, acts), { added: 2, linked: 2 });
  assert.equal(s.t.cardio.find((c) => c.workout_id === s.t.workouts[0].id).distance_km, 5.1);
  assert.equal(s.t.cardio.find((c) => c.activity_type === 'bike').avg_hr, 140);
  assert.equal(s.t.cardio.find((c) => c.activity_type === 'other').duration_min, 20);
  assert.deepEqual(mergeStrava(s, acts), { added: 0, linked: 0 });
  assert.equal(s.setting('strava_last_activity_date'), '2026-11-21');
});

import { loadDemoData } from '../site/js/demo.js';
import { personalRecords, prEvents } from '../site/js/calc.js';

test('demo data is deterministic and its records match the calculation module', async () => {
  const a = await fresh();
  const n = loadDemoData(a, { weeks: 16, end: '2026-11-20' });
  assert.ok(n > 40, `${n} workouts`);
  const b = await fresh();
  loadDemoData(b, { weeks: 16, end: '2026-11-20' });
  assert.deepEqual(b.t.sets.map((s) => [s.weight_kg, s.reps]), a.t.sets.map((s) => [s.weight_kg, s.reps]));
  // Bench press: recompute records independently from raw tables
  const bench = exId(a, 'Bench Press');
  const weIds = new Set(a.t.workout_exercises.filter((we) => we.exercise_id === bench).map((we) => we.id));
  const raw = a.t.sets.filter((s) => weIds.has(s.workout_exercise_id)).map((s) => {
    const we = a.t.workout_exercises.find((x) => x.id === s.workout_exercise_id);
    return { date: a.get('workouts', we.workout_id).date, weight_kg: s.weight_kg, reps: s.reps };
  });
  const heaviest = Math.max(...raw.map((s) => s.weight_kg));
  const pr = personalRecords(setsForExercise(a, bench));
  assert.equal(pr.heaviest.weight_kg, heaviest);
  assert.equal(pr.byReps[5].weight_kg, Math.max(...raw.filter((s) => s.reps === 5).map((s) => s.weight_kg)));
  assert.ok(prEvents(setsForExercise(a, bench)).length > 0, 'progression produces records over time');
});

import { latestRecords, setsByExercise } from '../site/js/queries.js';

test('latest records across exercises, newest first, one per exercise per day', async () => {
  const s = await fresh();
  saveStrengthWorkout(s, draftOf(s, '2026-11-01', [['Bench Press', [['100', '5']]], ['Back Squat', [['150', '5']]]]), toKgLb);
  saveStrengthWorkout(s, draftOf(s, '2026-11-08', [['Bench Press', [['105', '5'], ['110', '5']]]]), toKgLb);
  saveStrengthWorkout(s, draftOf(s, '2026-11-15', [['Back Squat', [['160', '5']]]]), toKgLb);
  const r = latestRecords(s);
  assert.deepEqual(r.map((x) => [x.exercise, x.date]), [['Back Squat', '2026-11-15'], ['Bench Press', '2026-11-08']]);
  assert.ok(Math.abs(r[1].weight_kg - 110 * 0.45359237) < 0.01);
  assert.deepEqual(latestRecords(s, { since: '2026-11-10' }).map((x) => x.exercise), ['Back Squat']);
  assert.equal(setsByExercise(s).get(exId(s, 'Bench Press')).length, 3);
});

import { saveTemplate, templateFromWorkout } from '../site/js/queries.js';

test('templates: save from a workout, edit and reorder, refuse bad input', async () => {
  const s = await fresh();
  const { workout } = saveStrengthWorkout(s, draftOf(s, '2026-11-16', [['Bench Press', [['100', '5'], ['100', '5'], ['100', '4']]], ['Pull-Up', [['0', '8'], ['0', '8']]]], { name: 'Push/Pull' }), toKgLb);
  const fromW = templateFromWorkout(s, workout.id);
  assert.equal(fromW.name, 'Push/Pull');
  assert.deepEqual(fromW.items.map((i) => [i.target_sets, i.target_reps]), [[3, 5], [2, 8]]);
  const tpl = saveTemplate(s, fromW);
  assert.equal(templateDetail(s, tpl.id).items.length, 2);
  saveTemplate(s, { id: tpl.id, name: 'Push/Pull v2', items: [...fromW.items].reverse() });
  const d = templateDetail(s, tpl.id);
  assert.equal(d.name, 'Push/Pull v2');
  assert.equal(d.items[0].exercise.name, 'Pull-Up');
  assert.equal(s.t.template_exercises.filter((te) => te.template_id === tpl.id).length, 2);
  assert.throws(() => saveTemplate(s, { name: '', items: fromW.items }), /name/);
  assert.throws(() => saveTemplate(s, { name: 'Empty', items: [] }), /at least one/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  e1rm, volume, weeklyVolume, personalRecords, prEvents, sessionsFor, movingAverage, mean, weeklyConsistency,
  workoutMinutes, workoutEffort, weekStats, toDisplayWeight, fromDisplayWeight, toDisplayDistance, fromDisplayDistance,
  toDisplayLength, fromDisplayLength,
} from '../site/js/calc.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('estimated 1-rep max (Epley) only for 1–12 reps', () => {
  close(e1rm(100, 5), 116.6666667);
  close(e1rm(100, 1), 103.3333333);
  close(e1rm(100, 12), 140);
  assert.equal(e1rm(100, 13), null);
  assert.equal(e1rm(100, 0), null);
  assert.equal(e1rm(0, 5), null);
  assert.equal(e1rm(null, 5), null);
});

test('volume and weekly volume', () => {
  assert.equal(volume([{ weight_kg: 100, reps: 5 }, { weight_kg: 50, reps: 10 }]), 1000);
  assert.equal(volume([{ weight_kg: 100, reps: 0 }, { weight_kg: 0, reps: 10 }]), 0);
  assert.equal(volume([]), 0);
  assert.deepEqual(weeklyVolume([
    { date: '2026-11-16', weight_kg: 100, reps: 5 }, { date: '2026-11-22', weight_kg: 10, reps: 10 }, { date: '2026-11-23', weight_kg: 20, reps: 1 },
  ]), { '2026-11-16': 600, '2026-11-23': 20 });
  assert.deepEqual(weeklyVolume([]), {});
});

test('personal records: heaviest per rep count and best e1RM', () => {
  const sets = [
    { date: '2026-10-01', weight_kg: 100, reps: 5 },
    { date: '2026-10-08', weight_kg: 105, reps: 5 },
    { date: '2026-10-08', weight_kg: 120, reps: 1 },
    { date: '2026-10-15', weight_kg: 80, reps: 15 }, // too many reps for e1RM
    { date: '2026-10-22', weight_kg: 105, reps: 5 }, // tie: earlier date keeps the record
  ];
  const pr = personalRecords(sets);
  assert.deepEqual(pr.byReps[5], { weight_kg: 105, date: '2026-10-08' });
  assert.deepEqual(pr.byReps[1], { weight_kg: 120, date: '2026-10-08' });
  assert.equal(pr.byReps[15].weight_kg, 80);
  close(pr.bestE1rm.value, 124); // 120 × (1 + 1/30) beats 105 × (1 + 5/30) = 122.5
  assert.equal(pr.bestE1rm.reps, 1);
  assert.equal(pr.heaviest.weight_kg, 120);
  const empty = personalRecords([]);
  assert.deepEqual(empty, { byReps: {}, bestE1rm: null, heaviest: null });
  assert.deepEqual(personalRecords([{ date: '2026-10-01', weight_kg: 50, reps: 0 }]).byReps, {});
});

test('record events: only when an earlier best is beaten', () => {
  const ev = prEvents([
    { date: '2026-10-01', weight_kg: 100, reps: 5 },
    { date: '2026-10-08', weight_kg: 100, reps: 5 },
    { date: '2026-10-15', weight_kg: 102.5, reps: 5 },
    { date: '2026-10-22', weight_kg: 90, reps: 8 }, // first at 8 reps, but e1RM 114 < 119.6: no record
  ]);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].date, '2026-10-15');
  assert.deepEqual(ev[0].kinds, ['reps', 'e1rm']);
  assert.deepEqual(prEvents([]), []);
  // a ramp within the first session is not a record
  assert.deepEqual(prEvents([{ date: '2026-10-01', weight_kg: 60, reps: 8 }, { date: '2026-10-01', weight_kg: 70, reps: 8 }]), []);
  // next session: only sets above the earlier days' best count, even several on one day
  const ev2 = prEvents([{ date: '2026-10-01', weight_kg: 70, reps: 8 }, { date: '2026-10-08', weight_kg: 72.5, reps: 8 }, { date: '2026-10-08', weight_kg: 75, reps: 8 }]);
  assert.deepEqual(ev2.map((e) => e.weight_kg), [72.5, 75]);
});

test('per-session summary', () => {
  const s = sessionsFor([{ date: '2026-10-01', weight_kg: 100, reps: 5 }, { date: '2026-10-01', weight_kg: 110, reps: 3 }, { date: '2026-10-08', weight_kg: 60, reps: 20 }]);
  assert.equal(s.length, 2);
  assert.equal(s[0].best_kg, 110);
  close(s[0].e1rm, 121);
  assert.equal(s[0].volume_kg, 830);
  assert.equal(s[1].e1rm, null); // 20 reps: no estimate
});

test('7-day moving average uses calendar days and skips missing days', () => {
  const ma = movingAverage([
    { date: '2026-11-01', value: 80 }, { date: '2026-11-02', value: 82 },
    { date: '2026-11-07', value: 78 }, // window 1–7: 80, 82, 78
    { date: '2026-11-08', value: 76 }, // window 2–8: 82, 78, 76 (Nov 1 drops out)
    { date: '2026-11-20', value: 75 }, // long gap: only itself
    { date: '2026-11-05', value: null },
  ]);
  assert.deepEqual(ma.map((p) => p.date), ['2026-11-01', '2026-11-02', '2026-11-07', '2026-11-08', '2026-11-20']);
  close(ma[2].avg, 80);
  close(ma[3].avg, 236 / 3);
  close(ma[4].avg, 75);
  assert.deepEqual(movingAverage([]), []);
});

test('mean ignores empty values', () => {
  assert.equal(mean([1, null, 3, undefined]), 2);
  assert.equal(mean([]), null);
});

test('weekly consistency and streak', () => {
  const dates = ['2026-11-02', '2026-11-04', '2026-11-05', '2026-11-09', '2026-11-11', '2026-11-12', '2026-11-17'];
  const c = weeklyConsistency(dates, 3, '2026-11-19', 4);
  assert.deepEqual(c.weeks.map((w) => [w.start, w.count, w.met]), [
    ['2026-10-26', 0, false], ['2026-11-02', 3, true], ['2026-11-09', 3, true], ['2026-11-16', 1, false],
  ]);
  assert.equal(c.streak, 2); // this week not met yet: doesn't break the streak
  assert.equal(weeklyConsistency([...dates, '2026-11-18', '2026-11-19'], 3, '2026-11-19', 4).streak, 3);
  assert.equal(weeklyConsistency([], 3, '2026-11-19').streak, 0);
});

test('workout minutes and effort', () => {
  const cardio = [{ workout_id: 2, duration_min: 30, rpe: 6 }, { workout_id: 2, duration_min: 10, rpe: 8 }];
  assert.equal(workoutMinutes({ id: 1, duration_min: 45 }, cardio), 45);
  assert.equal(workoutMinutes({ id: 2 }, cardio), 40);
  assert.equal(workoutMinutes({ id: 3 }, cardio), 0);
  assert.equal(workoutEffort({ id: 1, overall_rpe: 9 }, [{ rpe: 6 }], []), 9);
  assert.equal(workoutEffort({ id: 1 }, [{ rpe: 6 }, { rpe: 8 }, { rpe: null }], []), 7);
  assert.equal(workoutEffort({ id: 2 }, [], cardio), 7);
  assert.equal(workoutEffort({ id: 3 }, [], []), null);
});

test('week stats from tables', () => {
  const t = {
    workouts: [{ id: 1, date: '2026-11-16', overall_rpe: 8 }, { id: 2, date: '2026-11-18', duration_min: null }, { id: 3, date: '2026-11-25' }],
    workout_exercises: [{ id: 10, workout_id: 1 }],
    sets: [{ workout_exercise_id: 10, weight_kg: 100, reps: 5, rpe: 7 }, { workout_exercise_id: 10, weight_kg: 100, reps: 5 }],
    cardio: [{ workout_id: 2, duration_min: 30, distance_km: 5, rpe: 6 }],
    recovery_logs: [{ date: '2026-11-17', sleep_hours: 7 }, { date: '2026-11-18', sleep_hours: 8 }, { date: '2026-11-19', sleep_hours: null }],
    body_metrics: [{ date: '2026-11-20', weight_kg: 80 }, { date: '2026-11-22', weight_kg: 79 }],
  };
  const w = weekStats(t, '2026-11-16', 3);
  assert.equal(w.workouts, 2);
  assert.equal(w.met, false);
  assert.equal(w.volume_kg, 1000);
  assert.equal(w.avg_rpe, 7); // (8 + 6) / 2
  assert.equal(w.minutes, 30);
  assert.equal(w.avg_sleep, 7.5);
  assert.equal(w.sleep_nights, 2);
  assert.equal(w.weight_avg_kg, 79.5);
  assert.equal(w.distance_km, 5);
  const partial = weekStats(t, '2026-11-16', 3, '2026-11-17');
  assert.equal(partial.workouts, 1); // only Monday–Tuesday
  assert.equal(partial.avg_sleep, 7);
  const empty = weekStats({ workouts: [], workout_exercises: [], sets: [], cardio: [], recovery_logs: [], body_metrics: [] }, '2026-11-16', 3);
  assert.deepEqual([empty.workouts, empty.volume_kg, empty.avg_rpe, empty.avg_sleep, empty.weight_avg_kg], [0, 0, null, null, null]);
});

test('unit conversion round-trips', () => {
  close(toDisplayWeight(100, 'lb'), 220.4622622);
  close(fromDisplayWeight(220.4622622, 'lb'), 100);
  assert.equal(toDisplayWeight(100, 'kg'), 100);
  close(toDisplayDistance(10, 'mi'), 6.2137119);
  close(fromDisplayDistance(6.2137119, 'mi'), 10);
  close(toDisplayLength(2.54, 'lb'), 1);
  close(fromDisplayLength(1, 'lb'), 2.54);
  assert.equal(fromDisplayWeight('', 'lb'), null);
  assert.equal(toDisplayDistance(null, 'mi'), null);
});

test('week stats include steps (days with a step count only)', () => {
  const t = { workouts: [], workout_exercises: [], sets: [], cardio: [], body_metrics: [],
    recovery_logs: [{ date: '2026-11-16', steps: 8000 }, { date: '2026-11-17', steps: 12000 }, { date: '2026-11-18', sleep_hours: 7 }, { date: '2026-11-23', steps: 99999 }] };
  const w = weekStats(t, '2026-11-16', 3);
  assert.deepEqual([w.steps_total, w.avg_steps, w.steps_days], [20000, 10000, 2]);
  assert.equal(weekStats(t, '2026-11-16', 3, '2026-11-16').steps_total, 8000);
});

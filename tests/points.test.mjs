import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekPoints } from '../site/js/points.js';
import { DEFAULT_PROFILE } from '../site/js/store.js';

const empty = () => ({ workouts: [], cardio: [], water: [], meals: [], recovery_logs: [] });
const W = '2026-11-16';

test('points: workouts capped at target, minutes bonus, daily goals; win at 80%', () => {
  const t = empty();
  const p = { ...DEFAULT_PROFILE }; // 4/week, 150 min, 84 oz, 120 g, 7.5 h
  for (let i = 0; i < 5; i++) t.workouts.push({ id: i + 1, date: `2026-11-1${6 + (i % 3)}`, duration_min: 40 });
  t.workouts.push({ id: 9, date: '2026-11-15', duration_min: 300 }); // previous week
  t.water.push({ date: W, oz: 84 }, { date: '2026-11-17', oz: 60 });
  t.meals.push({ date: W, protein_g: 70 }, { date: W, protein_g: 55 });
  t.recovery_logs.push({ date: W, sleep_hours: 8 }, { date: '2026-11-17', sleep_hours: null });
  const w = weekPoints(t, p, W, '2026-11-19');
  assert.deepEqual(w.breakdown, { workouts: 400, minutes: 100, water: 20, protein: 20, sleep: 20, steps: 0 });
  assert.equal(w.points, 560);
  assert.equal(w.maxPoints, 1060); // 400 + 100 + 4 daily goals × 7 days × 20
  assert.equal(w.goalPoints, 850);
  assert.equal(w.won, false);
  assert.equal(w.daysLeft, 3);
  assert.equal(w.workoutsToGo, 0);
});

test('steps goal days earn points', () => {
  const t = empty();
  t.recovery_logs.push({ date: W, steps: 10000 }, { date: '2026-11-17', steps: 9999 }, { date: '2026-11-18', steps: 15000 });
  const w = weekPoints(t, DEFAULT_PROFILE, W, W);
  assert.equal(w.stepsDays, 2);
  assert.equal(w.breakdown.steps, 40);
});

test('cardio-only workouts count their cardio minutes; empty week scores 0', () => {
  const t = empty();
  t.workouts.push({ id: 1, date: W, duration_min: null });
  t.cardio.push({ workout_id: 1, duration_min: 160 });
  const w = weekPoints(t, { ...DEFAULT_PROFILE, weekly_target: 1 }, W, W);
  assert.equal(w.minutes, 160);
  assert.equal(w.breakdown.minutes, 100);
  assert.equal(weekPoints(empty(), DEFAULT_PROFILE, W, W).points, 0);
});

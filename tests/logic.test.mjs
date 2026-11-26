import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  weekStart, addDays, weekSummary, weekStreak, recovery, mergeStrava, emptyState, normalise, suggestPreset,
} from '../site/js/logic.js';
import { PRESETS } from '../site/js/presets.js';

const T = '2026-11-19'; // a Thursday
const W = weekStart(T); // Monday 2026-11-16

test('weeks start on Monday', () => {
  assert.equal(W, '2026-11-16');
  assert.equal(weekStart('2026-11-22'), '2026-11-16');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('points: workouts capped at goal, minutes bonus, daily goals', () => {
  const s = emptyState(); // goals: 4 workouts, 150 min, 84 oz, 120 g, 7.5 h
  for (let i = 0; i < 5; i++) s.workouts.push({ id: `w${i}`, date: addDays(W, i % 3), durationMin: 40, type: 'run' });
  s.water[W] = 84; s.water[addDays(W, 1)] = 64;
  s.meals.push({ id: 'm', date: W, name: 'x', proteinG: 130, kcal: 500 });
  s.sleep[W] = { hours: 8 };
  s.workouts.push({ id: 'old', date: addDays(W, -1), durationMin: 300, type: 'ride' }); // last week: ignored
  const w = weekSummary(s, W, T);
  assert.equal(w.workouts.length, 5);
  assert.equal(w.minutes, 200);
  assert.deepEqual(w.breakdown, { workouts: 400, minutes: 100, water: 20, protein: 20, sleep: 20 });
  assert.equal(w.points, 560);
  assert.equal(w.maxPoints, 400 + 100 + 420);
  assert.equal(w.goalPoints, 740); // 80% of 920, rounded to 10
  assert.equal(w.won, false);
  assert.equal(w.daysLeft, 3);
  assert.equal(w.workoutsToGo, 0);
});

test('streak counts consecutive won weeks', () => {
  const s = emptyState();
  s.goals.workoutsPerWeek = 1;
  // max = 100 + 100 + 420 = 620 → win at 500: one workout ≥150 min + 15 daily hits
  const winWeek = (start) => {
    s.workouts.push({ id: start, date: start, durationMin: 150, type: 'run' });
    for (let d = 0; d < 7; d++) { s.water[addDays(start, d)] = 100; s.sleep[addDays(start, d)] = { hours: 8 }; }
    s.meals.push({ id: `${start}m`, date: start, name: 'x', proteinG: 200 });
  };
  winWeek(addDays(W, -7));
  winWeek(addDays(W, -14));
  winWeek(addDays(W, -28)); // gap at -21 stops the streak
  assert.equal(weekStreak(s, T), 2);
  winWeek(W);
  assert.equal(weekSummary(s, W, T).won, true);
  assert.equal(weekStreak(s, T), 3);
});

test('recovery score blends sleep, quality, energy and soreness', () => {
  const s = emptyState();
  assert.equal(recovery(s, T), null);
  s.sleep[T] = { hours: 7.5, quality: 5 };
  s.checkins[T] = { energy: 5, soreness: 1 };
  assert.deepEqual(recovery(s, T), { score: 100, level: 'ready' });
  s.sleep[T] = { hours: 4, quality: 2 };
  s.checkins[T] = { energy: 2, soreness: 5 };
  const r = recovery(s, T);
  assert.equal(r.level, 'easy');
  assert.ok(r.score < 50);
});

test('low recovery suggests a mobility workout', () => {
  const s = emptyState();
  s.sleep[T] = { hours: 3, quality: 1 };
  assert.equal(suggestPreset(s, PRESETS, T).type, 'mobility');
  delete s.sleep[T];
  assert.notEqual(suggestPreset(s, PRESETS, T).type, 'mobility');
});

test('Strava merge: no duplicates, links to manual logs, keeps edits', () => {
  const s = emptyState();
  s.workouts.push({ id: 'mine', source: 'manual', date: '2026-11-18', type: 'run', title: 'My run', durationMin: 30, distanceKm: null });
  const acts = [
    { stravaId: '1', date: '2026-11-18', type: 'run', title: 'Morning Run', durationMin: 31, distanceKm: 5.2 },
    { stravaId: '2', date: '2026-11-17', type: 'ride', title: 'Ride', durationMin: 60, distanceKm: 25 },
  ];
  assert.deepEqual(mergeStrava(s, acts), { added: 1, linked: 1 });
  const mine = s.workouts.find((w) => w.id === 'mine');
  assert.equal(mine.stravaId, '1');
  assert.equal(mine.title, 'My run'); // user's title kept
  assert.equal(mine.distanceKm, 5.2); // missing distance filled
  assert.deepEqual(mergeStrava(s, acts), { added: 0, linked: 0 });
  assert.equal(s.workouts.length, 2);
  assert.equal(s.strava.lastActivityDate, '2026-11-18');
});

test('old saves in millilitres are converted to ounces', () => {
  const old = normalise({ version: 1, goals: { waterMl: 2500, proteinG: 150 }, water: { '2026-11-20': 2000, '2026-11-21': 750 } });
  assert.equal(old.version, 2);
  assert.equal(old.goals.waterOz, 84); // the old default becomes 84 oz
  assert.equal(old.goals.waterMl, undefined);
  assert.equal(old.goals.proteinG, 150);
  assert.deepEqual(old.water, { '2026-11-20': 68, '2026-11-21': 25 });
  assert.equal(normalise({ version: 1, goals: { waterMl: 3000 } }).goals.waterOz, 101);
  // already in ounces: left alone
  assert.deepEqual(normalise({ version: 2, goals: { waterOz: 90 }, water: { '2026-11-20': 40 } }).water, { '2026-11-20': 40 });
});

test('normalise repairs partial or broken saves', () => {
  const s = normalise({ goals: { waterOz: 100 }, workouts: 'oops' });
  assert.equal(s.goals.waterOz, 100);
  assert.equal(s.goals.proteinG, 120);
  assert.deepEqual(s.workouts, []);
  assert.deepEqual(normalise(null).meals, []);
});

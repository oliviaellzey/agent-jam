import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekInsights } from '../site/js/insights.js';
import { DEFAULT_PROFILE } from '../site/js/store.js';

const base = { workouts: 4, volume_kg: 10000, avg_rpe: 7, avg_sleep: 7.5 };

test('target met vs short, complete week vs in progress', () => {
  assert.match(weekInsights(base, base, { waterDays: 7 }, DEFAULT_PROFILE)[0], /Target met/);
  assert.match(weekInsights({ ...base, workouts: 2 }, base, { waterDays: 7 }, DEFAULT_PROFILE)[0], /2 workouts short/);
  assert.match(weekInsights({ ...base, workouts: 3 }, base, { waterDays: 7 }, DEFAULT_PROFILE, { complete: false })[0], /1 more workout to hit/);
});

test('volume swings, high effort, low sleep and water, capped at 3', () => {
  const tips = weekInsights({ ...base, volume_kg: 14000, avg_rpe: 9, avg_sleep: 6 }, base, { waterDays: 1 }, DEFAULT_PROFILE);
  assert.equal(tips.length, 3);
  assert.match(tips[1], /Volume jumped/);
  assert.match(tips[2], /effort was high/);
  assert.match(weekInsights({ ...base, volume_kg: 5000 }, base, { waterDays: 7 }, DEFAULT_PROFILE)[1], /Volume dropped/);
  assert.equal(weekInsights({ ...base, volume_kg: 5000 }, base, { waterDays: 7 }, DEFAULT_PROFILE, { complete: false }).length, 1);
  assert.deepEqual(weekInsights({ workouts: 0, volume_kg: 0, avg_rpe: null, avg_sleep: null }, null, { waterDays: 7 }, DEFAULT_PROFILE), ['You were 4 workouts short of your 4-a-week target. Try scheduling sessions on set days next week.']);
  assert.match(weekInsights({ ...base, avg_sleep: 6.25 }, base, { waterDays: 7 }, DEFAULT_PROFILE)[1], /Sleep averaged 6h 15/);
});

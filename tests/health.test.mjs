import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDuration, parseDistance, parseEnergy, toNumber, healthType, parseHealthText, mergeHealth, emptyState,
} from '../site/js/logic.js';

test('numbers in different regional formats', () => {
  assert.equal(toNumber('1,800'), 1800);
  assert.equal(toNumber('5,2'), 5.2);
  assert.equal(toNumber('5.21'), 5.21);
  assert.equal(toNumber('1.234,5'), 1234.5);
  assert.equal(toNumber('1,234.5'), 1234.5);
});

test('durations in the styles Shortcuts produces', () => {
  assert.equal(parseDuration('32:15'), 32);
  assert.equal(parseDuration('1:02:30'), 63);
  assert.equal(parseDuration('1 hr, 5 min'), 65);
  assert.equal(parseDuration('45 min'), 45);
  assert.equal(parseDuration('45 minutes 30 seconds'), 46);
  assert.equal(parseDuration('1h 30m'), 90);
  assert.equal(parseDuration('3600 s'), 60);
  assert.equal(parseDuration('1,800 sec'), 30);
  assert.equal(parseDuration('25'), 25);
  assert.equal(parseDuration(''), null);
  assert.equal(parseDuration('0 min'), null);
});

test('distances and energy', () => {
  assert.equal(parseDistance('5.21 km'), 5.21);
  assert.equal(parseDistance('3.1 mi'), 4.99);
  assert.equal(parseDistance('5,200 m'), 5.2);
  assert.equal(parseDistance('10 kilometers'), 10);
  assert.equal(parseDistance('6.2 miles'), 9.98);
  assert.equal(parseDistance('0 km'), null);
  assert.equal(parseDistance(''), null);
  assert.equal(parseEnergy('312 kcal'), 312);
  assert.equal(parseEnergy('312 Cal'), 312);
  assert.equal(parseEnergy('1306 kJ'), 312);
});

test('workout type names', () => {
  assert.equal(healthType('Running'), 'run');
  assert.equal(healthType('Outdoor Run'), 'run');
  assert.equal(healthType('HKWorkoutActivityTypeCycling'), 'ride');
  assert.equal(healthType('Traditional Strength Training'), 'strength');
  assert.equal(healthType('High Intensity Interval Training'), 'hiit');
  assert.equal(healthType('Hiking'), 'hike');
  assert.equal(healthType('Outdoor Walk'), 'walk');
  assert.equal(healthType('Yoga'), 'mobility');
  assert.equal(healthType('Pickleball'), 'other');
});

test('parse the Shortcut text, skipping broken lines', () => {
  const text = [
    '2026-11-24T07:30:00-08:00 | Running | 32:15 | 5.21 km | 312 kcal',
    '2026-11-23T18:05:00-08:00 | Traditional Strength Training | 45 min |  | 250 kcal',
    'garbage line',
    '2026-11-22 | Cycling | 1 hr, 5 min | 24.1 km | ',
    '',
    'Nov 21, 2026 at 6:15 AM | Yoga | 20 min | | ',
  ].join('\n');
  const { workouts, skipped } = parseHealthText(text);
  assert.equal(skipped, 1);
  assert.equal(workouts.length, 4);
  assert.deepEqual(workouts[0], {
    healthKey: '2026-11-24T07:30|run|32', date: '2026-11-24', type: 'run', title: 'Running', durationMin: 32, distanceKm: 5.21, kcal: 312,
  });
  assert.equal(workouts[1].distanceKm, null);
  assert.equal(workouts[2].healthKey, '2026-11-22|ride|65');
  assert.equal(workouts[3].date, '2026-11-21');
  assert.equal(workouts[3].type, 'mobility');
});

test('merging: no duplicates on repeat runs, links to Strava or manual logs', () => {
  const s = emptyState();
  s.workouts.push({ id: 'st', source: 'strava', stravaId: '9', date: '2026-11-24', type: 'run', title: 'Morning Run', durationMin: 33, distanceKm: null });
  const { workouts } = parseHealthText('2026-11-24T07:30 | Running | 32 min | 5.2 km | 300 kcal\n2026-11-23T18:00 | Strength Training | 40 min | | ');
  assert.deepEqual(mergeHealth(s, workouts), { added: 1, linked: 1 });
  const st = s.workouts.find((w) => w.id === 'st');
  assert.equal(st.distanceKm, 5.2);
  assert.equal(st.title, 'Morning Run');
  assert.deepEqual(mergeHealth(s, workouts), { added: 0, linked: 0 });
  assert.equal(s.workouts.length, 2);
  assert.equal(s.workouts[1].source, 'health');
});

test('only the first 500 lines are read', () => {
  const lines = Array.from({ length: 600 }, (_, i) => `2026-01-01T00:${String(i % 60).padStart(2, '0')} | Walk | ${i + 1} min | |`);
  assert.equal(parseHealthText(lines.join('\n')).workouts.length, 500);
});

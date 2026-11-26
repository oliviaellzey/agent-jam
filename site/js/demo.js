// Optional demo data: a realistic training history for trying the app and for
// performance tests. Deterministic (same input → same data).
import { addDays, today, weekday } from './dates.js';
import { saveStrengthWorkout, saveCardio } from './queries.js';

/** Fill an empty store with `weeks` of workouts, weigh-ins and sleep, ending `end`. */
export function loadDemoData(store, { weeks = 16, end = today() } = {}) {
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const id = (name) => store.t.exercises.find((e) => e.name === name)?.id;
  const plan = {
    0: ['Upper', [['Bench Press', 60, 5], ['Barbell Row', 55, 8], ['Overhead Press', 37.5, 8], ['Lat Pulldown', 50, 10], ['Biceps Curl', 12, 12]]],
    2: ['Legs', [['Back Squat', 80, 5], ['Romanian Deadlift', 70, 8], ['Bulgarian Split Squat', 16, 8], ['Leg Curl', 35, 12], ['Calf Raise', 60, 15]]],
    4: ['Full body', [['Deadlift', 100, 5], ['Incline Dumbbell Press', 22, 10], ['Pull-Up', 0, 8], ['Goblet Squat', 24, 12], ['Plank', 0, 1]]],
  };
  const start = addDays(end, -7 * weeks + 1);
  let weight = 84;
  let count = 0;
  for (let d = start, i = 0; d <= end; d = addDays(d, 1), i++) {
    const wd = weekday(d);
    const progress = i / 7; // weeks in
    if (rand() < 0.8) store.upsertByDate('body_metrics', d, { weight_kg: Math.round((weight += (rand() - 0.56) * 0.35) * 10) / 10 });
    if (rand() < 0.85) store.upsertByDate('recovery_logs', d, { sleep_hours: Math.round((6.2 + rand() * 2.3) * 4) / 4, resting_hr: Math.round(58 - progress * 0.05 + rand() * 6), hrv_ms: Math.round(45 + progress * 0.1 + rand() * 20), feel_score: 1 + Math.floor(rand() * 5) });
    if (d === end || rand() < 0.12) continue; // skipped sessions
    if (plan[wd]) {
      const [name, items] = plan[wd];
      const exercises = items.filter(([ex]) => id(ex)).map(([ex, base, reps]) => {
        const w = base ? Math.round((base * (1 + progress * 0.012) + (rand() - 0.5) * 2) / 2.5) * 2.5 : 0;
        return { exercise_id: id(ex), sets: [0, 1, 2].map((k) => ({ weight: String(w), reps: String(reps + (k === 2 && reps > 1 && rand() < 0.3 ? -1 : 0)), rpe: k === 2 ? String(7 + Math.round(rand() * 4) / 2) : '' })) };
      });
      saveStrengthWorkout(store, { date: d, name, exercises, duration_min: 45 + Math.round(rand() * 25), overall_rpe: String(6 + Math.round(rand() * 6) / 2) }, (v) => Number(v));
      count++;
    } else if (wd === 5 || (wd === 1 && rand() < 0.7)) {
      const km = wd === 5 ? 8 + rand() * 6 : 4 + rand() * 3;
      saveCardio(store, { date: d, activity_type: rand() < 0.75 ? 'run' : 'bike', duration_min: Math.round(km * (5.3 + rand())), distance_km: Math.round(km * 100) / 100, avg_hr: Math.round(140 + rand() * 20), rpe: 5 + Math.round(rand() * 6) / 2, name: wd === 5 ? 'Long run' : 'Easy run' });
      count++;
    }
  }
  return count;
}

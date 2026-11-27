// Pure calculations (no screen or storage code): 1-rep max, volume, personal
// records, moving averages, weekly consistency, weekly summaries, units.

import { addDays, weekStart, daysBetween } from './dates.js';

// ---- units (stored in kg and km) ----
export const KG_PER_LB = 0.45359237;
export const KM_PER_MI = 1.609344;
export const CM_PER_IN = 2.54;
export const toDisplayWeight = (kg, unit) => (kg == null ? null : unit === 'lb' ? kg / KG_PER_LB : kg);
export const fromDisplayWeight = (v, unit) => (v == null || v === '' ? null : unit === 'lb' ? Number(v) * KG_PER_LB : Number(v));
export const toDisplayDistance = (km, unit) => (km == null ? null : unit === 'mi' ? km / KM_PER_MI : km);
export const fromDisplayDistance = (v, unit) => (v == null || v === '' ? null : unit === 'mi' ? Number(v) * KM_PER_MI : Number(v));
/** Body measurements follow the weight unit: inches with lb, cm with kg. */
export const toDisplayLength = (cm, weightUnit) => (cm == null ? null : weightUnit === 'lb' ? cm / CM_PER_IN : cm);
export const fromDisplayLength = (v, weightUnit) => (v == null || v === '' ? null : weightUnit === 'lb' ? Number(v) * CM_PER_IN : Number(v));
export const roundTo = (x, step = 0.1) => (x == null ? null : Math.round(x / step) * step);

// ---- strength ----
export const MAX_E1RM_REPS = 12;

/** Estimated 1-rep max (Epley): weight × (1 + reps / 30). Only for 1–12 reps; otherwise null. */
export function e1rm(weight, reps) {
  if (!(reps >= 1) || reps > MAX_E1RM_REPS || !(weight > 0)) return null;
  return weight * (1 + reps / 30);
}

/** Volume of sets: Σ weight × reps (sets with 0 or missing reps add nothing). */
export const volume = (sets) => sets.reduce((t, s) => t + (s.reps >= 1 && s.weight_kg > 0 ? s.weight_kg * s.reps : 0), 0);

/** Group dated sets by week (Monday start): { 'YYYY-MM-DD': volume }. */
export function weeklyVolume(datedSets) {
  const out = {};
  for (const s of datedSets) {
    const w = weekStart(s.date);
    out[w] = (out[w] || 0) + volume([s]);
  }
  return out;
}

/**
 * Personal records for one exercise from dated sets [{ date, weight_kg, reps }].
 * - byReps: heaviest weight for each rep count
 * - bestE1rm: highest estimated 1-rep max (sets of ≤ 12 reps)
 * - heaviest: heaviest single set
 * The earliest set wins ties.
 */
export function personalRecords(sets) {
  const sorted = [...sets].filter((s) => s.reps >= 1).sort((a, b) => a.date.localeCompare(b.date));
  const byReps = {};
  let bestE1rm = null;
  let heaviest = null;
  for (const s of sorted) {
    const w = s.weight_kg || 0;
    if (!byReps[s.reps] || w > byReps[s.reps].weight_kg) byReps[s.reps] = { weight_kg: w, date: s.date };
    const est = e1rm(w, s.reps);
    if (est != null && (!bestE1rm || est > bestE1rm.value)) bestE1rm = { value: est, weight_kg: w, reps: s.reps, date: s.date };
    if (!heaviest || w > heaviest.weight_kg) heaviest = { weight_kg: w, reps: s.reps, date: s.date };
  }
  return { byReps, bestE1rm, heaviest };
}

/**
 * Records broken over time, oldest first. A set is a record when it beats the best
 * from earlier days: heavier for its rep count, or a higher estimated 1-rep max.
 * Sets on the same day are compared only with earlier days (warm-up ramps in one
 * session aren't records), and the first day at a rep count doesn't count.
 */
export function prEvents(sets) {
  const sorted = [...sets].filter((s) => s.reps >= 1 && s.weight_kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const best = {};
  let bestEst = null;
  const events = [];
  for (let i = 0; i < sorted.length;) {
    const day = sorted[i].date;
    const group = [];
    while (i < sorted.length && sorted[i].date === day) group.push(sorted[i++]);
    for (const s of group) {
      const est = e1rm(s.weight_kg, s.reps);
      const kinds = [];
      if (best[s.reps] != null && s.weight_kg > best[s.reps]) kinds.push('reps');
      if (est != null && bestEst != null && est > bestEst) kinds.push('e1rm');
      if (kinds.length) events.push({ ...s, e1rm: est, kinds });
    }
    for (const s of group) {
      const est = e1rm(s.weight_kg, s.reps);
      if (best[s.reps] == null || s.weight_kg > best[s.reps]) best[s.reps] = s.weight_kg;
      if (est != null && (bestEst == null || est > bestEst)) bestEst = est;
    }
  }
  return events;
}

/** Per-session summary for one exercise: best set weight, best e1RM, volume. */
export function sessionsFor(sets) {
  const byDate = new Map();
  for (const s of sets) {
    const cur = byDate.get(s.date) || { date: s.date, best_kg: 0, e1rm: null, volume_kg: 0, sets: 0 };
    cur.best_kg = Math.max(cur.best_kg, s.weight_kg || 0);
    const est = e1rm(s.weight_kg, s.reps);
    if (est != null) cur.e1rm = Math.max(cur.e1rm ?? 0, est);
    cur.volume_kg += volume([s]);
    cur.sets++;
    byDate.set(s.date, cur);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// ---- trends ----
/**
 * Trailing moving average over calendar days: each point averages the values
 * from the `days` days ending on its date. Missing days are skipped, not zero.
 * Input: [{ date, value }] (any order). Output: [{ date, value, avg }] by date.
 */
export function movingAverage(points, days = 7) {
  const sorted = points.filter((p) => p.value != null && Number.isFinite(p.value)).sort((a, b) => a.date.localeCompare(b.date));
  let start = 0;
  let sum = 0;
  return sorted.map((p, i) => {
    sum += p.value;
    while (daysBetween(sorted[start].date, p.date) >= days) { sum -= sorted[start].value; start++; }
    return { date: p.date, value: p.value, avg: sum / (i - start + 1) };
  });
}

/** Average of numbers, ignoring null/undefined; null when empty. */
export function mean(values) {
  const v = values.filter((x) => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/**
 * Weekly consistency against a target: the last `weeks` weeks ending with the week
 * containing `asOf`. Returns weeks (oldest first) and the streak of met weeks,
 * counting this week only once it's met.
 */
export function weeklyConsistency(workoutDates, target, asOf, weeks = 12) {
  const counts = {};
  for (const d of workoutDates) { const w = weekStart(d); counts[w] = (counts[w] || 0) + 1; }
  const current = weekStart(asOf);
  const list = Array.from({ length: weeks }, (_, i) => {
    const start = addDays(current, -7 * (weeks - 1 - i));
    const count = counts[start] || 0;
    return { start, count, met: count >= target, current: start === current };
  });
  let streak = list.at(-1).met ? 1 : 0;
  for (let w = addDays(current, -7); (counts[w] || 0) >= target; w = addDays(w, -7)) streak++;
  return { weeks: list, streak };
}

// ---- workouts & weeks ----
/** Minutes for a workout: its own duration, else the sum of its cardio entries. */
export function workoutMinutes(workout, cardioRows) {
  if (workout.duration_min) return workout.duration_min;
  return cardioRows.filter((c) => c.workout_id === workout.id).reduce((t, c) => t + (c.duration_min || 0), 0);
}

/** A workout's effort: overall RPE if given, else the average of its set and cardio RPEs. */
export function workoutEffort(workout, setRows, cardioRows) {
  if (workout.overall_rpe != null) return workout.overall_rpe;
  return mean([...setRows.map((s) => s.rpe), ...cardioRows.filter((c) => c.workout_id === workout.id).map((c) => c.rpe)]);
}

/**
 * Summary of one week from plain table arrays (see store.t):
 * workouts vs target, minutes, volume, average effort, sleep, weight trend, distance.
 * `through` (optional) stops early, e.g. to compare with the same point last week.
 */
export function weekStats(t, start, target, through = null) {
  const end = through && through < addDays(start, 6) ? through : addDays(start, 6);
  const inWeek = (d) => d >= start && d <= end;
  const workouts = t.workouts.filter((w) => inWeek(w.date));
  const ids = new Set(workouts.map((w) => w.id));
  const weByWorkout = new Map();
  for (const we of t.workout_exercises) if (ids.has(we.workout_id)) (weByWorkout.get(we.workout_id) || weByWorkout.set(we.workout_id, []).get(we.workout_id)).push(we.id);
  const setsByWe = new Map();
  for (const s of t.sets) (setsByWe.get(s.workout_exercise_id) || setsByWe.set(s.workout_exercise_id, []).get(s.workout_exercise_id)).push(s);
  const cardio = t.cardio.filter((c) => ids.has(c.workout_id));
  let vol = 0;
  const efforts = [];
  for (const w of workouts) {
    const sets = (weByWorkout.get(w.id) || []).flatMap((id) => setsByWe.get(id) || []);
    vol += volume(sets);
    const e = workoutEffort(w, sets, cardio);
    if (e != null) efforts.push(e);
  }
  const sleep = t.recovery_logs.filter((r) => inWeek(r.date)).map((r) => r.sleep_hours);
  const steps = t.recovery_logs.filter((r) => inWeek(r.date) && r.steps != null).map((r) => r.steps);
  const weights = t.body_metrics.filter((b) => b.weight_kg != null).map((b) => ({ date: b.date, value: b.weight_kg }));
  const ma = movingAverage(weights).filter((p) => p.date <= end);
  return {
    start,
    end,
    workouts: workouts.length,
    target,
    met: workouts.length >= target,
    minutes: workouts.reduce((tot, w) => tot + workoutMinutes(w, cardio), 0),
    volume_kg: vol,
    avg_rpe: mean(efforts),
    avg_sleep: mean(sleep),
    steps_total: steps.reduce((a, b) => a + b, 0),
    avg_steps: mean(steps),
    steps_days: steps.length,
    sleep_nights: sleep.filter((x) => x != null).length,
    weight_avg_kg: ma.length ? ma.at(-1).avg : null,
    distance_km: cardio.reduce((tot, c) => tot + (c.distance_km || 0), 0),
  };
}

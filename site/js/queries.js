// Business logic over the store (no screen code): workout details, last session
// lookups, saving a logged workout, history filtering and per-exercise data.

import { prEvents } from './calc.js';

/** Dated sets for one exercise: [{ date, workout_id, weight_kg, reps, rpe, set_number }]. */
export function setsForExercise(store, exerciseId) {
  const t = store.t;
  const out = [];
  for (const we of t.workout_exercises) {
    if (we.exercise_id !== exerciseId) continue;
    const w = store.get('workouts', we.workout_id);
    if (!w) continue;
    for (const s of t.sets) if (s.workout_exercise_id === we.id) out.push({ date: w.date, workout_id: w.id, weight_kg: s.weight_kg, reps: s.reps, rpe: s.rpe, set_number: s.set_number });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.workout_id - b.workout_id || a.set_number - b.set_number);
}

/** A workout with its exercises (ordered, with sets) and cardio entries. */
export function workoutDetail(store, id) {
  const w = store.get('workouts', id);
  if (!w) return null;
  const exercises = store.where('workout_exercises', 'workout_id', w.id)
    .sort((a, b) => a.position - b.position)
    .map((we) => ({
      ...we,
      exercise: store.get('exercises', we.exercise_id),
      sets: store.where('sets', 'workout_exercise_id', we.id).sort((a, b) => a.set_number - b.set_number),
    }));
  return { ...w, exercises, cardio: store.where('cardio', 'workout_id', w.id) };
}

/**
 * The most recent earlier session of an exercise: { date, workout_id, sets } or null.
 * "Earlier" means on or before `onOrBefore`, excluding the workout being edited.
 */
export function lastSession(store, exerciseId, { onOrBefore = '9999-12-31', excludeWorkoutId = null } = {}) {
  const all = setsForExercise(store, exerciseId).filter((s) => s.date <= onOrBefore && s.workout_id !== excludeWorkoutId);
  if (!all.length) return null;
  const last = all.at(-1);
  const sets = all.filter((s) => s.workout_id === last.workout_id);
  return { date: last.date, workout_id: last.workout_id, sets };
}

/** The most recent workout that has strength exercises. */
export function lastStrengthWorkout(store) {
  const withExercises = new Set(store.t.workout_exercises.map((we) => we.workout_id));
  return store.t.workouts.filter((w) => withExercises.has(w.id))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0] || null;
}

/** Template with its ordered exercises. */
export function templateDetail(store, id) {
  const tpl = store.get('templates', id);
  if (!tpl) return null;
  const items = store.where('template_exercises', 'template_id', tpl.id).sort((a, b) => a.position - b.position)
    .map((te) => ({ ...te, exercise: store.get('exercises', te.exercise_id) })).filter((te) => te.exercise);
  return { ...tpl, items };
}

/**
 * Check a draft before saving. Draft sets hold display-unit strings; `toKg` converts.
 * Returns { workout, exercises: [{ exercise_id, sets: [{ weight_kg, reps, rpe }] }] }.
 * Empty rows are dropped; a row with a weight but no reps is an error.
 */
export function cleanDraft(store, draft, toKg) {
  const exercises = [];
  for (const [i, ex] of draft.exercises.entries()) {
    const e = store.get('exercises', ex.exercise_id);
    if (!e) throw new Error(`Exercise ${i + 1} no longer exists`);
    const sets = [];
    for (const [j, s] of ex.sets.entries()) {
      const w = String(s.weight ?? '').trim();
      const r = String(s.reps ?? '').trim();
      const rpe = String(s.rpe ?? '').trim();
      if (!w && !r && !rpe) continue;
      if (!r) throw new Error(`${e.name}, set ${j + 1}: enter the reps`);
      const reps = Number(r);
      if (!Number.isInteger(reps) || reps < 1) throw new Error(`${e.name}, set ${j + 1}: reps must be a whole number of 1 or more`);
      const weight = w ? Number(w) : 0;
      if (!Number.isFinite(weight) || weight < 0) throw new Error(`${e.name}, set ${j + 1}: weight must be 0 or more`);
      let rpeN = null;
      if (rpe) {
        rpeN = Number(rpe);
        if (!(rpeN >= 1 && rpeN <= 10) || Math.round(rpeN * 2) !== rpeN * 2) throw new Error(`${e.name}, set ${j + 1}: RPE must be 1–10 in steps of 0.5`);
      }
      sets.push({ weight_kg: Math.round(toKg(weight) * 1000) / 1000, reps, rpe: rpeN });
    }
    if (sets.length) exercises.push({ exercise_id: e.id, sets });
  }
  if (!exercises.length) throw new Error('Add at least one set with reps');
  return {
    workout: {
      date: draft.date,
      name: draft.name || null,
      notes: draft.notes || null,
      template_id: draft.template_id || null,
      overall_rpe: draft.overall_rpe === '' || draft.overall_rpe == null ? null : Number(draft.overall_rpe),
      duration_min: draft.duration_min === '' || draft.duration_min == null ? null : Math.round(Number(draft.duration_min)),
    },
    exercises,
  };
}

/**
 * Save a strength workout (new, or replacing an existing one's exercises).
 * Validates everything first so nothing is half-saved. Returns { workout, prs }.
 */
export function saveStrengthWorkout(store, draft, toKg) {
  const clean = cleanDraft(store, draft, toKg);
  let workout;
  if (draft.id && store.get('workouts', draft.id)) {
    workout = store.update('workouts', draft.id, clean.workout);
    for (const we of store.where('workout_exercises', 'workout_id', workout.id)) store.remove('workout_exercises', we.id);
  } else {
    workout = store.insert('workouts', { ...clean.workout, source: 'manual' });
  }
  clean.exercises.forEach((ex, position) => {
    const we = store.insert('workout_exercises', { workout_id: workout.id, exercise_id: ex.exercise_id, position });
    ex.sets.forEach((s, i) => store.insert('sets', { workout_exercise_id: we.id, set_number: i + 1, ...s }));
  });
  // Records set in this workout
  const prs = [];
  for (const ex of clean.exercises) {
    const events = prEvents(setsForExercise(store, ex.exercise_id)).filter((e) => e.workout_id === workout.id);
    if (events.length) {
      const best = events.reduce((a, b) => ((b.e1rm ?? 0) > (a.e1rm ?? 0) ? b : a));
      prs.push({ exercise: store.get('exercises', ex.exercise_id).name, weight_kg: best.weight_kg, reps: best.reps });
    }
  }
  return { workout, prs };
}

/** Workouts for the History list, newest first, with optional filters. */
export function historyList(store, { from = null, to = null, exerciseId = null } = {}) {
  let rows = store.t.workouts;
  if (from) rows = rows.filter((w) => w.date >= from);
  if (to) rows = rows.filter((w) => w.date <= to);
  if (exerciseId) {
    const ids = new Set(store.t.workout_exercises.filter((we) => we.exercise_id === exerciseId).map((we) => we.workout_id));
    rows = rows.filter((w) => ids.has(w.id));
  }
  return [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

/**
 * Save a cardio/other activity: one workout with one cardio entry.
 * f: { id?, date, activity_type, duration_min, distance_km, avg_hr, rpe, name, notes }
 */
export function saveCardio(store, f) {
  const cardio = { activity_type: f.activity_type, duration_min: f.duration_min, distance_km: f.distance_km, avg_hr: f.avg_hr, rpe: f.rpe };
  const workoutFields = { date: f.date, name: f.name || null, notes: f.notes || null, duration_min: f.duration_min, overall_rpe: f.rpe };
  if (f.id && store.get('workouts', f.id)) {
    const existing = store.where('cardio', 'workout_id', f.id)[0];
    // validate both before writing either
    store.update('workouts', f.id, workoutFields);
    if (existing) store.update('cardio', existing.id, cardio); else store.insert('cardio', { workout_id: f.id, ...cardio });
    return store.get('workouts', f.id);
  }
  const w = store.insert('workouts', { ...workoutFields, source: 'manual' });
  try { store.insert('cardio', { workout_id: w.id, ...cardio }); } catch (e) { store.remove('workouts', w.id); throw e; }
  return w;
}

/** One-line description of a workout for lists. */
export function workoutSummary(store, w) {
  const ex = store.where('workout_exercises', 'workout_id', w.id);
  const cardio = store.where('cardio', 'workout_id', w.id);
  const setCount = ex.reduce((t, we) => t + store.where('sets', 'workout_exercise_id', we.id).length, 0);
  return { kind: ex.length ? 'strength' : cardio.length ? 'cardio' : 'other', exercises: ex.length, sets: setCount, cardio: cardio[0] || null };
}

// ---- Strava ----
const STRAVA_TO_ACTIVITY = { run: 'run', ride: 'bike', walk: 'walk', hike: 'walk', swim: 'swim', row: 'other', hiit: 'other', mobility: 'other', other: 'other' };

/**
 * Merge activities from the Strava function ({ stravaId, date, type, title, durationMin, distanceKm, avgHr }).
 * Already-imported ones are skipped (your edits are kept). One matching a workout you
 * logged yourself on the same day (same activity, or a strength session) is linked instead.
 */
export function mergeStrava(store, activities) {
  let added = 0;
  let linked = 0;
  let newest = store.setting('strava_last_activity_date');
  for (const a of activities) {
    if (store.t.workouts.some((w) => w.strava_id === a.stravaId)) continue;
    const activity = STRAVA_TO_ACTIVITY[a.type];
    const sameDay = store.t.workouts.filter((w) => w.date === a.date && !w.strava_id);
    const match = sameDay.find((w) => {
      const s = workoutSummary(store, w);
      return activity ? s.cardio?.activity_type === activity : s.kind === 'strength';
    });
    try {
      if (match) {
        store.update('workouts', match.id, { strava_id: a.stravaId });
        const c = store.where('cardio', 'workout_id', match.id)[0];
        if (c && c.distance_km == null && a.distanceKm != null) store.update('cardio', c.id, { distance_km: a.distanceKm });
        linked++;
      } else {
        const minutes = Math.max(1, a.durationMin || 1);
        const w = store.insert('workouts', { date: a.date, name: a.title, duration_min: minutes, source: 'strava', strava_id: a.stravaId });
        if (activity) store.insert('cardio', { workout_id: w.id, activity_type: activity, duration_min: minutes, distance_km: a.distanceKm ?? null, avg_hr: a.avgHr ?? null });
        added++;
      }
      if (!newest || a.date > newest) newest = a.date;
    } catch { /* skip an activity Pulse can't store rather than stop the sync */ }
  }
  if (newest) store.setSetting('strava_last_activity_date', newest);
  return { added, linked };
}

/** Every exercise's dated sets in one pass: Map(exercise_id → sets oldest first). */
export function setsByExercise(store) {
  const t = store.t;
  const weMap = new Map(t.workout_exercises.map((we) => [we.id, we]));
  const out = new Map();
  for (const s of t.sets) {
    const we = weMap.get(s.workout_exercise_id);
    const w = we && store.get('workouts', we.workout_id);
    if (!w) continue;
    if (!out.has(we.exercise_id)) out.set(we.exercise_id, []);
    out.get(we.exercise_id).push({ date: w.date, workout_id: w.id, weight_kg: s.weight_kg, reps: s.reps, rpe: s.rpe });
  }
  for (const list of out.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

/** Most recent records across all exercises (one per exercise per day), newest first. */
export function latestRecords(store, { since = '0000-01-01', limit = 3 } = {}) {
  const out = [];
  for (const [exId, sets] of setsByExercise(store)) {
    const byDay = new Map();
    for (const e of prEvents(sets)) {
      if (e.date < since) continue;
      const cur = byDay.get(e.date);
      if (!cur || (e.e1rm ?? 0) > (cur.e1rm ?? 0)) byDay.set(e.date, e);
    }
    for (const e of byDay.values()) out.push({ ...e, exercise_id: exId, exercise: store.get('exercises', exId)?.name });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || (b.e1rm ?? 0) - (a.e1rm ?? 0)).slice(0, limit);
}

/**
 * Create or replace a template. items: [{ exercise_id, target_sets, target_reps }] in order.
 * Validates everything before writing.
 */
export function saveTemplate(store, { id = null, name, notes = null, items }) {
  if (!String(name || '').trim()) throw new Error('Give the template a name');
  if (!items.length) throw new Error('Add at least one exercise');
  for (const it of items) if (!store.get('exercises', it.exercise_id)) throw new Error('An exercise in this template no longer exists');
  const tpl = id && store.get('templates', id) ? store.update('templates', id, { name, notes }) : store.insert('templates', { name, notes });
  for (const te of store.where('template_exercises', 'template_id', tpl.id)) store.remove('template_exercises', te.id);
  items.forEach((it, position) => store.insert('template_exercises', { template_id: tpl.id, exercise_id: it.exercise_id, position, target_sets: it.target_sets || null, target_reps: it.target_reps || null }));
  return tpl;
}

/** Template items from a logged workout: each exercise with its set count and most common reps. */
export function templateFromWorkout(store, workoutId) {
  const w = workoutDetail(store, workoutId);
  if (!w) return null;
  const items = w.exercises.map((we) => {
    const reps = we.sets.map((s) => s.reps);
    const mode = reps.sort((a, b) => reps.filter((r) => r === b).length - reps.filter((r) => r === a).length)[0] ?? null;
    return { exercise_id: we.exercise_id, target_sets: we.sets.length || null, target_reps: mode };
  });
  return { name: w.name || `Workout ${w.date}`, items };
}

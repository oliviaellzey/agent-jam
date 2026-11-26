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

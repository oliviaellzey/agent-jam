// Export helpers (pure): CSV text for each kind of data, in readable columns.
// Weights/distances are given in both stored metric units and your display units.
import { workoutDetail } from './queries.js';
import { toDisplayWeight, toDisplayDistance } from './calc.js';

export function csvCell(v) {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Quote when needed; neutralise leading =,+,-,@ so spreadsheets don't run it as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export const toCsv = (columns, rows) => [columns.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n') + '\r\n';

const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

/** { 'filename.csv': text } for everything a person might want in a spreadsheet. */
export function buildCsvs(store) {
  const p = store.profile();
  const wu = p.weight_unit;
  const du = p.distance_unit;
  const t = store.t;
  const workouts = [...t.workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const setRows = [];
  for (const w of workouts) {
    const d = workoutDetail(store, w.id);
    for (const we of d.exercises) {
      for (const s of we.sets) setRows.push([w.date, w.id, w.name, we.exercise?.name, we.exercise?.muscle_group, s.set_number, r2(s.weight_kg), r2(toDisplayWeight(s.weight_kg, wu)), s.reps, s.rpe, w.overall_rpe, w.duration_min, w.notes]);
    }
  }
  const cardioRows = t.cardio.map((c) => ({ c, w: store.get('workouts', c.workout_id) })).filter(({ w }) => w)
    .sort((a, b) => a.w.date.localeCompare(b.w.date))
    .map(({ c, w }) => [w.date, w.id, w.name, c.activity_type, c.duration_min, r2(c.distance_km), r2(toDisplayDistance(c.distance_km, du)), c.avg_hr, c.rpe, w.strava_id, w.notes]);
  const byDate = (rows) => [...rows].sort((a, b) => a.date.localeCompare(b.date));
  return {
    'pulse-strength-sets.csv': toCsv(['date', 'workout_id', 'workout', 'exercise', 'muscle_group', 'set', 'weight_kg', `weight_${wu}`, 'reps', 'rpe', 'workout_rpe', 'workout_minutes', 'notes'], setRows),
    'pulse-cardio.csv': toCsv(['date', 'workout_id', 'name', 'activity', 'minutes', 'distance_km', `distance_${du}`, 'avg_hr', 'rpe', 'strava_id', 'notes'], cardioRows),
    'pulse-body.csv': toCsv(['date', 'weight_kg', `weight_${wu}`, 'waist_cm', 'other_cm'], byDate(t.body_metrics).map((b) => [b.date, r2(b.weight_kg), r2(toDisplayWeight(b.weight_kg, wu)), r2(b.waist_cm), b.other_json])),
    'pulse-recovery.csv': toCsv(['date', 'sleep_hours', 'resting_hr', 'hrv_ms', 'feel_1_to_5', 'steps'], byDate(t.recovery_logs).map((r) => [r.date, r.sleep_hours, r.resting_hr, r.hrv_ms, r.feel_score, r.steps])),
    'pulse-meals.csv': toCsv(['date', 'meal', 'name', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'source', 'description'], byDate(t.meals).map((m) => [m.date, m.slot, m.name, m.kcal, m.protein_g, m.carbs_g, m.fat_g, m.fiber_g, m.source, m.description])),
    'pulse-water.csv': toCsv(['date', 'oz'], byDate(t.water).map((w) => [w.date, w.oz])),
    'pulse-exercises.csv': toCsv(['id', 'name', 'type', 'muscle_group', 'archived'], t.exercises.map((e) => [e.id, e.name, e.type, e.muscle_group, e.archived])),
    'pulse-templates.csv': toCsv(['template', 'position', 'exercise', 'target_sets', 'target_reps'], t.template_exercises.map((te) => [store.get('templates', te.template_id)?.name, te.position + 1, store.get('exercises', te.exercise_id)?.name, te.target_sets, te.target_reps])),
  };
}

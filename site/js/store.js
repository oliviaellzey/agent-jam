// The data layer: the PRD's tables, held in memory for speed and saved through
// an adapter (IndexedDB in the browser, memory in tests). Every row has id,
// created_at and updated_at. Weights are kg and distances km internally.

export const TABLES = [
  'profile', 'exercises', 'workouts', 'workout_exercises', 'sets', 'cardio',
  'body_metrics', 'recovery_logs', 'templates', 'template_exercises',
  'meals', 'water', 'settings',
];

export const GOALS = ['strength', 'endurance', 'fat_loss', 'general'];
export const ACTIVITY_TYPES = ['run', 'bike', 'walk', 'swim', 'other'];
export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core', 'full body', 'cardio'];

export const DEFAULT_PROFILE = {
  id: 1,
  goal: 'general',
  weekly_target: 4,
  weight_unit: 'lb',
  distance_unit: 'mi',
  target_weight_kg: null,
  minutes_target: 150,
  water_oz: 84,
  protein_g: 110,
  carbs_g: 275,
  fat_g: 73,
  fiber_g: 25,
  calories_kcal: 2200,
  sleep_h: 7.5,
  steps_goal: 10000,
  theme: 'dark',
  show_streak: true,
};

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export class ValidationError extends Error {}
const fail = (msg) => { throw new ValidationError(msg); };

/** Optional number within a range; null when empty. */
function optNum(v, name, { min = -Infinity, max = Infinity, int = false, step } = {}) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(`${name} must be a number`);
  if (n < min || n > max) fail(`${name} must be between ${min} and ${max}`);
  if (int && !Number.isInteger(n)) fail(`${name} must be a whole number`);
  if (step && Math.abs(Math.round(n / step) * step - n) > 1e-9) fail(`${name} must be in steps of ${step}`);
  return n;
}
const reqNum = (v, name, o) => { const n = optNum(v, name, o); if (n == null) fail(`${name} is required`); return n; };
const optStr = (v, max = 500) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));
const reqDate = (v, name = 'Date') => (isDate(v) ? v : fail(`${name} must be a valid date`));

/** Per-table cleaning and constraints (PRD "Constraints"). Returns the cleaned fields. */
const VALIDATE = {
  profile: (r) => ({
    goal: GOALS.includes(r.goal) ? r.goal : fail('Pick a goal'),
    weekly_target: reqNum(r.weekly_target, 'Workouts per week', { min: 1, max: 14, int: true }),
    weight_unit: ['lb', 'kg'].includes(r.weight_unit) ? r.weight_unit : fail('Weight unit must be lb or kg'),
    distance_unit: ['mi', 'km'].includes(r.distance_unit) ? r.distance_unit : fail('Distance unit must be mi or km'),
    target_weight_kg: optNum(r.target_weight_kg, 'Target weight', { min: 20, max: 400 }),
    minutes_target: reqNum(r.minutes_target, 'Minutes per week', { min: 10, max: 3000 }),
    water_oz: reqNum(r.water_oz, 'Water per day', { min: 8, max: 300 }),
    protein_g: reqNum(r.protein_g, 'Protein per day', { min: 10, max: 400 }),
    carbs_g: reqNum(r.carbs_g ?? DEFAULT_PROFILE.carbs_g, 'Carbs per day', { min: 10, max: 1000 }),
    fat_g: reqNum(r.fat_g ?? DEFAULT_PROFILE.fat_g, 'Fat per day', { min: 5, max: 400 }),
    fiber_g: reqNum(r.fiber_g ?? DEFAULT_PROFILE.fiber_g, 'Fiber per day', { min: 1, max: 150 }),
    calories_kcal: reqNum(r.calories_kcal, 'Calories per day', { min: 800, max: 8000 }),
    sleep_h: reqNum(r.sleep_h, 'Sleep per night', { min: 4, max: 12 }),
    steps_goal: reqNum(r.steps_goal ?? DEFAULT_PROFILE.steps_goal, 'Steps per day', { min: 500, max: 100000, int: true }),
    theme: ['dark', 'light', 'system'].includes(r.theme) ? r.theme : 'dark',
    show_streak: r.show_streak !== false,
  }),
  exercises: (r) => ({
    name: optStr(r.name, 80) || fail('Exercise name is required'),
    type: ['strength', 'cardio'].includes(r.type) ? r.type : fail('Type must be strength or cardio'),
    muscle_group: MUSCLE_GROUPS.includes(r.muscle_group) ? r.muscle_group : fail('Pick a muscle group'),
    archived: Boolean(r.archived),
  }),
  workouts: (r) => ({
    date: reqDate(r.date),
    name: optStr(r.name, 120),
    notes: optStr(r.notes, 2000),
    template_id: optNum(r.template_id, 'Template', { min: 1, int: true }),
    overall_rpe: optNum(r.overall_rpe, 'Effort', { min: 1, max: 10, step: 0.5 }),
    duration_min: optNum(r.duration_min, 'Duration', { min: 1, max: 1440 }),
    source: ['manual', 'strava', 'v1'].includes(r.source) ? r.source : 'manual',
    strava_id: optStr(r.strava_id, 40),
  }),
  workout_exercises: (r) => ({
    workout_id: reqNum(r.workout_id, 'Workout', { min: 1, int: true }),
    exercise_id: reqNum(r.exercise_id, 'Exercise', { min: 1, int: true }),
    position: reqNum(r.position, 'Position', { min: 0, int: true }),
    notes: optStr(r.notes, 500),
  }),
  sets: (r) => ({
    workout_exercise_id: reqNum(r.workout_exercise_id, 'Exercise', { min: 1, int: true }),
    set_number: reqNum(r.set_number, 'Set number', { min: 1, int: true }),
    weight_kg: reqNum(r.weight_kg ?? 0, 'Weight', { min: 0, max: 1000 }),
    reps: reqNum(r.reps, 'Reps', { min: 1, max: 1000, int: true }),
    rpe: optNum(r.rpe, 'RPE', { min: 1, max: 10, step: 0.5 }),
  }),
  cardio: (r) => ({
    workout_id: reqNum(r.workout_id, 'Workout', { min: 1, int: true }),
    activity_type: ACTIVITY_TYPES.includes(r.activity_type) ? r.activity_type : fail('Pick an activity'),
    duration_min: reqNum(r.duration_min, 'Duration', { min: 1, max: 1440 }),
    distance_km: optNum(r.distance_km, 'Distance', { min: 0, max: 1000 }),
    avg_hr: optNum(r.avg_hr, 'Average heart rate', { min: 30, max: 250, int: true }),
    rpe: optNum(r.rpe, 'RPE', { min: 1, max: 10, step: 0.5 }),
  }),
  body_metrics: (r) => ({
    date: reqDate(r.date),
    weight_kg: optNum(r.weight_kg, 'Weight', { min: 20, max: 400 }),
    waist_cm: optNum(r.waist_cm, 'Waist', { min: 30, max: 250 }),
    other_json: r.other_json && typeof r.other_json === 'object' ? r.other_json : null,
  }),
  recovery_logs: (r) => ({
    date: reqDate(r.date),
    sleep_hours: optNum(r.sleep_hours, 'Sleep hours', { min: 0, max: 24 }),
    resting_hr: optNum(r.resting_hr, 'Resting heart rate', { min: 25, max: 200, int: true }),
    hrv_ms: optNum(r.hrv_ms, 'HRV', { min: 1, max: 300 }),
    feel_score: optNum(r.feel_score, 'How you feel', { min: 1, max: 5, int: true }),
    steps: optNum(r.steps, 'Steps', { min: 0, max: 200000, int: true }),
  }),
  templates: (r) => ({
    name: optStr(r.name, 120) || fail('Template name is required'),
    notes: optStr(r.notes, 2000),
  }),
  template_exercises: (r) => ({
    template_id: reqNum(r.template_id, 'Template', { min: 1, int: true }),
    exercise_id: reqNum(r.exercise_id, 'Exercise', { min: 1, int: true }),
    position: reqNum(r.position, 'Position', { min: 0, int: true }),
    target_sets: optNum(r.target_sets, 'Target sets', { min: 1, max: 20, int: true }),
    target_reps: optNum(r.target_reps, 'Target reps', { min: 1, max: 100, int: true }),
  }),
  meals: (r) => ({
    date: reqDate(r.date),
    name: optStr(r.name, 80) || fail('Give the meal a name'),
    kcal: optNum(r.kcal, 'Calories', { min: 0, max: 10000 }) ?? 0,
    protein_g: optNum(r.protein_g, 'Protein', { min: 0, max: 500 }) ?? 0,
    carbs_g: optNum(r.carbs_g, 'Carbs', { min: 0, max: 1500 }) ?? 0,
    fat_g: optNum(r.fat_g, 'Fat', { min: 0, max: 500 }) ?? 0,
    fiber_g: optNum(r.fiber_g, 'Fiber', { min: 0, max: 200 }) ?? 0,
    slot: ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(r.slot) ? r.slot : 'Snack',
    description: optStr(r.description, 1000),
    source: r.source === 'ai' ? 'ai' : 'manual',
  }),
  water: (r) => ({ date: reqDate(r.date), oz: reqNum(r.oz, 'Water', { min: 0, max: 1000 }) }),
  settings: (r) => ({ key: optStr(r.key, 80) || fail('key required'), value: r.value ?? null }),
};

/** Tables keyed by date: at most one row per date. */
const ONE_PER_DATE = new Set(['body_metrics', 'recovery_logs', 'water']);

/** Child tables to delete along with a parent. */
const CASCADE = {
  workouts: [['workout_exercises', 'workout_id'], ['cardio', 'workout_id']],
  workout_exercises: [['sets', 'workout_exercise_id']],
  templates: [['template_exercises', 'template_id']],
};

export function memoryAdapter(initial = {}) {
  const data = structuredClone(initial);
  return {
    data,
    async load() { return structuredClone(data); },
    async put(table, row) { (data[table] ||= []); const i = data[table].findIndex((r) => r.id === row.id); if (i >= 0) data[table][i] = structuredClone(row); else data[table].push(structuredClone(row)); },
    async del(table, id) { data[table] = (data[table] || []).filter((r) => r.id !== id); },
    async replaceAll(all) { for (const k of Object.keys(data)) delete data[k]; Object.assign(data, structuredClone(all)); },
  };
}

export function createStore(adapter, { now = () => new Date().toISOString(), onError = console.error } = {}) {
  const t = Object.fromEntries(TABLES.map((n) => [n, []]));
  const byId = Object.fromEntries(TABLES.map((n) => [n, new Map()]));
  let pending = Promise.resolve();
  const listeners = new Set();

  const persist = (fn) => { pending = pending.then(fn).catch(onError); return pending; };
  const changed = (table) => { for (const l of listeners) l(table); };
  const index = (table) => { byId[table] = new Map(t[table].map((r) => [r.id, r])); };
  const nextId = (table) => t[table].reduce((m, r) => Math.max(m, r.id), 0) + 1;

  const store = {
    t,
    /** Wait until every write so far has been saved. */
    flush: () => pending,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    async load() {
      const data = await adapter.load();
      for (const n of TABLES) { t[n] = Array.isArray(data[n]) ? data[n] : []; index(n); }
      if (!t.profile.length) store.insert('profile', { ...DEFAULT_PROFILE });
      // Profiles saved before a goal existed (e.g. steps_goal) get its default filled in.
      else if (Object.keys(DEFAULT_PROFILE).some((k) => !(k in t.profile[0]))) store.update('profile', t.profile[0].id, {});
      return store;
    },

    get: (table, id) => byId[table].get(Number(id)) || null,
    where: (table, field, value) => t[table].filter((r) => r[field] === value),

    insert(table, fields) {
      const clean = VALIDATE[table](fields);
      if (ONE_PER_DATE.has(table) && t[table].some((r) => r.date === clean.date)) fail(`There's already an entry for ${clean.date}`);
      if (table === 'exercises') store.assertUniqueName(clean.name);
      const ts = now();
      const row = { id: table === 'profile' ? 1 : (Number.isInteger(fields.id) && !byId[table].has(fields.id) ? fields.id : nextId(table)), ...clean, created_at: ts, updated_at: ts };
      t[table].push(row);
      byId[table].set(row.id, row);
      persist(() => adapter.put(table, row));
      changed(table);
      return row;
    },

    update(table, id, patch) {
      const row = store.get(table, id);
      if (!row) fail('That item no longer exists');
      const clean = VALIDATE[table]({ ...row, ...patch });
      if (ONE_PER_DATE.has(table) && clean.date !== row.date && t[table].some((r) => r.date === clean.date)) fail(`There's already an entry for ${clean.date}`);
      if (table === 'exercises' && clean.name.toLowerCase() !== row.name.toLowerCase()) store.assertUniqueName(clean.name);
      Object.assign(row, clean, { updated_at: now() });
      persist(() => adapter.put(table, row));
      changed(table);
      return row;
    },

    /** Insert or merge the row for a date (body metrics, recovery, water). */
    upsertByDate(table, date, patch) {
      const row = t[table].find((r) => r.date === date);
      return row ? store.update(table, row.id, patch) : store.insert(table, { date, ...patch });
    },

    remove(table, id) {
      id = Number(id);
      if (table === 'exercises') {
        const used = t.workout_exercises.some((r) => r.exercise_id === id) || t.template_exercises.some((r) => r.exercise_id === id);
        if (used) { store.update('exercises', id, { archived: true }); return 'archived'; }
      }
      for (const [child, key] of CASCADE[table] || []) {
        for (const c of t[child].filter((r) => r[key] === id)) store.remove(child, c.id);
      }
      const before = t[table].length;
      t[table] = t[table].filter((r) => r.id !== id);
      byId[table].delete(id);
      if (t[table].length !== before) { persist(() => adapter.del(table, id)); changed(table); }
      return 'deleted';
    },

    assertUniqueName(name) {
      if (t.exercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) fail(`An exercise called "${name}" already exists`);
    },

    /** The profile, with defaults for any goal it was saved without (never undefined). */
    profile: () => {
      const p = t.profile[0];
      for (const [k, v] of Object.entries(DEFAULT_PROFILE)) if (p[k] === undefined) p[k] = v;
      return p;
    },
    setting: (key, fallback = null) => t.settings.find((r) => r.key === key)?.value ?? fallback,
    setSetting(key, value) {
      const row = t.settings.find((r) => r.key === key);
      return row ? store.update('settings', row.id, { value }) : store.insert('settings', { key, value });
    },

    /** Everything, for export. */
    dump() { return { app: 'pulse', version: 2, exported_at: now(), tables: structuredClone(t) }; },

    /** Replace all data with an export (validates every row first; nothing changes on error). */
    async restore(dump) {
      if (!dump || dump.app !== 'pulse' || !dump.tables) fail("That file isn't a Pulse export");
      const next = {};
      for (const n of TABLES) {
        const rows = Array.isArray(dump.tables[n]) ? dump.tables[n] : [];
        next[n] = rows.map((r, i) => {
          if (!Number.isInteger(r.id) || r.id < 1) fail(`Bad id in ${n} row ${i + 1}`);
          try { return { id: r.id, ...VALIDATE[n](r), created_at: r.created_at || now(), updated_at: r.updated_at || now() }; } catch (e) { fail(`${n} row ${i + 1}: ${e.message}`); }
          return null;
        });
      }
      if (!next.profile.length) next.profile = [{ ...DEFAULT_PROFILE, created_at: now(), updated_at: now() }];
      await pending;
      await adapter.replaceAll(next);
      for (const n of TABLES) { t[n] = next[n]; index(n); }
      changed('*');
    },

    async clearAll() {
      await pending;
      await adapter.replaceAll({});
      for (const n of TABLES) { t[n] = []; index(n); }
      store.insert('profile', { ...DEFAULT_PROFILE });
      changed('*');
    },
  };
  return store;
}

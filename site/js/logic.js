// Pure functions: dates, weekly totals, points, streaks and recovery.
// No page or storage code here, so it can be tested on its own.

// ---- dates (local calendar days as 'YYYY-MM-DD'; weeks start Monday) ----
const DAY = 86_400_000;
const toUTC = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const fromUTC = (t) => new Date(t).toISOString().slice(0, 10);

export const addDays = (s, n) => fromUTC(toUTC(s) + n * DAY);
export const weekday = (s) => (new Date(toUTC(s)).getUTCDay() + 6) % 7; // 0 = Monday
export const weekStart = (s) => addDays(s, -weekday(s));
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);
export function today(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
export const weekDates = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

// ---- state ----
export const DEFAULT_GOALS = {
  workoutsPerWeek: 4,
  minutesPerWeek: 150,
  waterMl: 2500,
  proteinG: 120,
  caloriesKcal: 2200,
  sleepH: 7.5,
};

export function emptyState() {
  return {
    version: 1,
    name: '',
    goals: { ...DEFAULT_GOALS },
    workouts: [], // { id, date, type, title, durationMin, distanceKm?, notes?, presetId?, stravaId?, source }
    meals: [], // { id, date, name, kcal, proteinG, slot }
    water: {}, // { 'YYYY-MM-DD': ml }
    sleep: {}, // { 'YYYY-MM-DD' (morning of): { hours, quality 1-5 } }
    checkins: {}, // { 'YYYY-MM-DD': { energy 1-5, soreness 1-5 } }
    strava: { lastSync: null, lastActivityDate: null },
    health: { lastImport: null, imported: 0 },
  };
}

/** Fill in anything missing (older saves, hand-edited imports). */
export function normalise(s) {
  const base = emptyState();
  const out = { ...base, ...(s && typeof s === 'object' ? s : {}) };
  out.goals = { ...base.goals, ...(out.goals || {}) };
  for (const k of ['workouts', 'meals']) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of ['water', 'sleep', 'checkins']) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
  out.strava = { ...base.strava, ...(out.strava || {}) };
  out.health = { ...base.health, ...(out.health || {}) };
  return out;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ---- daily & weekly totals ----
export const proteinOn = (s, date) => s.meals.filter((m) => m.date === date).reduce((t, m) => t + (Number(m.proteinG) || 0), 0);
export const kcalOn = (s, date) => s.meals.filter((m) => m.date === date).reduce((t, m) => t + (Number(m.kcal) || 0), 0);
export const waterOn = (s, date) => Number(s.water[date]) || 0;
export const sleepOn = (s, date) => s.sleep[date]?.hours ?? null;

export const POINTS = { workout: 100, minutesGoal: 100, dailyGoal: 20 };
export const WIN_SHARE = 0.8; // reach 80% of the possible points to win the week

/**
 * Everything the scoreboard and goal rows need for one week.
 * `asOf` limits "days so far" for the current week.
 */
export function weekSummary(s, start, asOf) {
  const g = s.goals;
  const dates = weekDates(start);
  const end = dates[6];
  const workouts = s.workouts.filter((w) => w.date >= start && w.date <= end);
  const minutes = workouts.reduce((t, w) => t + (Number(w.durationMin) || 0), 0);
  const days = dates.map((d) => ({
    date: d,
    future: asOf ? d > asOf : false,
    water: waterOn(s, d),
    protein: proteinOn(s, d),
    kcal: kcalOn(s, d),
    sleep: sleepOn(s, d),
    workouts: workouts.filter((w) => w.date === d).length,
  }));
  for (const d of days) {
    d.waterHit = d.water >= g.waterMl;
    d.proteinHit = d.protein >= g.proteinG;
    d.sleepHit = d.sleep != null && d.sleep >= g.sleepH;
  }
  const count = (k) => days.filter((d) => d[k]).length;
  const breakdown = {
    workouts: Math.min(workouts.length, g.workoutsPerWeek) * POINTS.workout,
    minutes: minutes >= g.minutesPerWeek ? POINTS.minutesGoal : 0,
    water: count('waterHit') * POINTS.dailyGoal,
    protein: count('proteinHit') * POINTS.dailyGoal,
    sleep: count('sleepHit') * POINTS.dailyGoal,
  };
  const points = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const maxPoints = g.workoutsPerWeek * POINTS.workout + POINTS.minutesGoal + 3 * 7 * POINTS.dailyGoal;
  const goalPoints = Math.round((maxPoints * WIN_SHARE) / 10) * 10;
  const daysLeft = asOf && asOf >= start && asOf <= end ? daysBetween(asOf, end) : 0;
  const sleeps = days.map((d) => d.sleep).filter((h) => h != null);
  return {
    start, end, days, workouts, minutes, breakdown, points, maxPoints, goalPoints, daysLeft,
    won: points >= goalPoints,
    pct: Math.min(100, Math.round((points / goalPoints) * 100)),
    waterDaysHit: count('waterHit'),
    proteinDaysHit: count('proteinHit'),
    sleepDaysHit: count('sleepHit'),
    avgSleep: sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null,
    workoutsToGo: Math.max(0, g.workoutsPerWeek - workouts.length),
  };
}

/** Completed weeks in a row (before the current one) that were won; the current week counts once won. */
export function weekStreak(s, asOf) {
  const current = weekStart(asOf);
  let n = weekSummary(s, current, asOf).won ? 1 : 0;
  for (let w = addDays(current, -7), i = 0; i < 520; w = addDays(w, -7), i++) {
    if (!weekSummary(s, w).won) break;
    n++;
  }
  return n;
}

/** Last `n` weeks' results, oldest first, for the streak strip. */
export function recentWeeks(s, asOf, n = 8) {
  const current = weekStart(asOf);
  return Array.from({ length: n }, (_, i) => {
    const start = addDays(current, -7 * (n - 1 - i));
    const sum = weekSummary(s, start, start === current ? asOf : undefined);
    return { start, won: sum.won, current: start === current };
  });
}

// ---- recovery ----
/**
 * Recovery score 0–100 from last night's sleep (vs goal), sleep quality,
 * and today's energy and soreness check-in. Missing inputs are skipped.
 */
export function recovery(s, date) {
  const parts = [];
  const night = s.sleep[date];
  if (night?.hours != null) parts.push([Math.min(1, night.hours / s.goals.sleepH), 0.4]);
  if (night?.quality) parts.push([(night.quality - 1) / 4, 0.2]);
  const c = s.checkins[date];
  if (c?.energy) parts.push([(c.energy - 1) / 4, 0.2]);
  if (c?.soreness) parts.push([(5 - c.soreness) / 4, 0.2]);
  if (!parts.length) return null;
  const wsum = parts.reduce((t, [, w]) => t + w, 0);
  const score = Math.round((parts.reduce((t, [v, w]) => t + v * w, 0) / wsum) * 100);
  const level = score >= 75 ? 'ready' : score >= 50 ? 'steady' : 'easy';
  return { score, level };
}

export const RECOVERY_TEXT = {
  ready: ['Ready to train', 'You\'re well recovered. A good day for a hard session.'],
  steady: ['Steady', 'Train as planned, but keep the effort moderate.'],
  easy: ['Take it easy', 'Your body needs rest. Try mobility or a gentle walk today.'],
};

// ---- suggestions & Strava merge ----
/** Pick the next pre-set workout: mobility when recovery is low, otherwise the one done longest ago. */
export function suggestPreset(s, presets, date) {
  const r = recovery(s, date);
  const pool = r?.level === 'easy' ? presets.filter((p) => p.type === 'mobility') : presets.filter((p) => p.type !== 'mobility');
  const lastDone = (p) => s.workouts.filter((w) => w.presetId === p.id).map((w) => w.date).sort().at(-1) || '';
  return [...pool].sort((a, b) => lastDone(a).localeCompare(lastDone(b)))[0] || presets[0];
}

/**
 * Merge Strava activities into the workout list. Already-imported activities are
 * skipped (your edits are kept). An activity on the same day and type as a
 * workout you logged yourself is linked to it instead of being added twice.
 */
export function mergeStrava(s, activities) {
  let added = 0;
  let linked = 0;
  for (const a of activities) {
    if (s.workouts.some((w) => w.stravaId === a.stravaId)) continue;
    const manual = s.workouts.find((w) => !w.stravaId && w.source !== 'strava' && w.date === a.date && w.type === a.type);
    if (manual) {
      manual.stravaId = a.stravaId;
      if (manual.distanceKm == null && a.distanceKm != null) manual.distanceKm = a.distanceKm;
      linked++;
    } else {
      s.workouts.push({ id: uid(), source: 'strava', ...a });
      added++;
    }
    if (!s.strava.lastActivityDate || a.date > s.strava.lastActivityDate) s.strava.lastActivityDate = a.date;
  }
  return { added, linked };
}

// ---- Apple Health (via an iPhone Shortcut) ----
// The Shortcut sends one workout per line:  START | TYPE | DURATION | DISTANCE | ENERGY
// e.g. "2026-11-24T07:30:00-08:00 | Running | 32:15 | 5.21 km | 312 kcal"
// Shortcuts formats values differently by iOS version and language, so parsing is forgiving.

/** "1,800" → 1800, "5,2" → 5.2, "1.234,5" → 1234.5 */
export function toNumber(str) {
  let s = String(str).replace(/\s/g, '');
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (/,\d{3}(?!\d)/.test(s) && !/,\d{1,2}$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

/** Minutes from "32:15", "1:02:30", "1 hr, 5 min", "45 min", "3600 s", or a bare number of minutes. */
export function parseDuration(str) {
  const s = String(str ?? '').toLowerCase().trim();
  if (!s) return null;
  let min = null;
  const clock = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (clock) {
    min = clock[3] != null ? +clock[1] * 60 + +clock[2] + +clock[3] / 60 : +clock[1] + +clock[2] / 60;
  } else {
    const re = /(\d[\d.,]*)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g;
    let m;
    let total = 0;
    let found = false;
    while ((m = re.exec(s))) {
      const v = toNumber(m[1]) || 0;
      const u = m[2][0];
      total += u === 'h' ? v * 60 : u === 's' ? v / 60 : v;
      found = true;
    }
    if (found) min = total;
    else if (/^\d[\d.,]*$/.test(s)) min = toNumber(s);
  }
  return min && min > 0 ? Math.max(1, Math.round(min)) : null;
}

const DIST_TO_KM = { km: 1, kilometer: 1, kilometre: 1, mi: 1.609344, mile: 1.609344, m: 0.001, meter: 0.001, metre: 0.001, yd: 0.0009144, yard: 0.0009144, ft: 0.0003048, feet: 0.0003048, foot: 0.0003048 };
/** Kilometres from "5.21 km", "3.1 mi", "5,200 m"; a bare number is taken as km. */
export function parseDistance(str) {
  const s = String(str ?? '').toLowerCase().trim();
  const m = s.match(/(\d[\d.,]*)\s*([a-z]*)/);
  if (!m) return null;
  const v = toNumber(m[1]);
  const unit = Object.keys(DIST_TO_KM).find((u) => m[2] === u || m[2] === `${u}s`) || (m[2] ? null : 'km');
  if (!v || !unit) return null;
  return Math.round(v * DIST_TO_KM[unit] * 100) / 100;
}

/** Kilocalories from "312 kcal", "312 Cal", "1306 kJ". */
export function parseEnergy(str) {
  const s = String(str ?? '').toLowerCase().trim();
  const m = s.match(/(\d[\d.,]*)\s*(kcal|cal|kj)?/);
  if (!m) return null;
  const v = toNumber(m[1]);
  if (!v) return null;
  return Math.round(m[2] === 'kj' ? v / 4.184 : v);
}

const HEALTH_TYPES = [
  [/run/, 'run'], [/cycl|bik|ride|spin/, 'ride'], [/swim/, 'swim'], [/hik/, 'hike'], [/walk/, 'walk'],
  [/strength|weight|core|functional/, 'strength'], [/hiit|interval|cross|boot|kickbox|mixed cardio/, 'hiit'],
  [/yoga|pilates|mobility|flexib|cooldown|mind|stretch|tai chi/, 'mobility'], [/row/, 'row'],
];
export function healthType(name) {
  const s = String(name ?? '').replace(/^HKWorkoutActivityType/i, '').toLowerCase();
  return (HEALTH_TYPES.find(([re]) => re.test(s)) || [null, 'other'])[1];
}
const tidyName = (name) => String(name ?? '').replace(/^HKWorkoutActivityType/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim();

/** Turn the Shortcut's text into workouts. Returns { workouts, skipped }. */
export function parseHealthText(text) {
  const workouts = [];
  let skipped = 0;
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 500);
  for (const line of lines) {
    const [start = '', type = '', duration = '', distance = '', energy = ''] = line.split('|').map((p) => p.trim());
    let date = (start.match(/\d{4}-\d{2}-\d{2}/) || [])[0];
    let time = (start.match(/\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/) || [])[1] || null;
    if (!date) { // fall back to whatever date format the phone used
      const d = new Date(start.replace(/ at /i, ' '));
      if (!Number.isNaN(d.getTime())) {
        date = today(d);
        time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      }
    }
    const durationMin = parseDuration(duration);
    if (!date || !durationMin) { skipped++; continue; }
    const t = healthType(type);
    workouts.push({
      healthKey: `${date}${time ? `T${time}` : ''}|${t}|${durationMin}`,
      date,
      type: t,
      title: tidyName(type) || 'Workout',
      durationMin,
      distanceKm: parseDistance(distance),
      kcal: parseEnergy(energy),
    });
  }
  return { workouts, skipped };
}

/**
 * Add Apple Health workouts. Ones already imported are skipped. One on the same day
 * and type as a workout already here (logged by you, or from Strava) is linked to it
 * instead of being added twice.
 */
export function mergeHealth(s, list) {
  let added = 0;
  let linked = 0;
  for (const h of list) {
    if (s.workouts.some((w) => w.healthKey === h.healthKey)) continue;
    const match = s.workouts.find((w) => !w.healthKey && w.date === h.date && w.type === h.type);
    if (match) {
      match.healthKey = h.healthKey;
      if (match.distanceKm == null && h.distanceKm != null) match.distanceKm = h.distanceKm;
      if (match.kcal == null && h.kcal != null) match.kcal = h.kcal;
      linked++;
    } else {
      s.workouts.push({ id: uid(), source: 'health', ...h });
      added++;
    }
  }
  return { added, linked };
}

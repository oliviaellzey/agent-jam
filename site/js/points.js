// Weekly points scoreboard (pure). Earn points for workouts, weekly minutes, and
// each day you hit your water, protein, sleep and steps goals. Reach 80% to win the week.
import { addDays, daysBetween, weekDates } from './dates.js';
import { workoutMinutes } from './calc.js';

export const POINTS = { workout: 100, minutesGoal: 100, dailyGoal: 20 };
export const WIN_SHARE = 0.8;

export const waterOn = (t, date) => t.water.find((w) => w.date === date)?.oz || 0;
export const proteinOn = (t, date) => t.meals.filter((m) => m.date === date).reduce((s, m) => s + (m.protein_g || 0), 0);
export const kcalOn = (t, date) => t.meals.filter((m) => m.date === date).reduce((s, m) => s + (m.kcal || 0), 0);
/** Totals for a day: { kcal, protein_g, carbs_g, fat_g, fiber_g }. */
export function nutritionOn(t, date) {
  const out = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  for (const m of t.meals) if (m.date === date) for (const k of Object.keys(out)) out[k] += m[k] || 0;
  return out;
}
export const sleepOn = (t, date) => t.recovery_logs.find((r) => r.date === date)?.sleep_hours ?? null;
export const stepsOn = (t, date) => t.recovery_logs.find((r) => r.date === date)?.steps ?? null;

/** Points for the week starting `start` (Monday). `asOf` (today) limits days left. */
export function weekPoints(t, profile, start, asOf) {
  const end = addDays(start, 6);
  const workouts = t.workouts.filter((w) => w.date >= start && w.date <= end);
  const minutes = workouts.reduce((s, w) => s + workoutMinutes(w, t.cardio), 0);
  const days = weekDates(start).map((d) => ({
    date: d,
    water: waterOn(t, d),
    protein: proteinOn(t, d),
    sleep: sleepOn(t, d),
    steps: stepsOn(t, d),
  }));
  for (const d of days) {
    d.waterHit = d.water >= profile.water_oz;
    d.proteinHit = d.protein >= profile.protein_g;
    d.sleepHit = d.sleep != null && d.sleep >= profile.sleep_h;
    d.stepsHit = d.steps != null && d.steps >= profile.steps_goal;
  }
  const count = (k) => days.filter((d) => d[k]).length;
  const breakdown = {
    workouts: Math.min(workouts.length, profile.weekly_target) * POINTS.workout,
    minutes: minutes >= profile.minutes_target ? POINTS.minutesGoal : 0,
    water: count('waterHit') * POINTS.dailyGoal,
    protein: count('proteinHit') * POINTS.dailyGoal,
    sleep: count('sleepHit') * POINTS.dailyGoal,
    steps: count('stepsHit') * POINTS.dailyGoal,
  };
  const points = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const maxPoints = profile.weekly_target * POINTS.workout + POINTS.minutesGoal + 4 * 7 * POINTS.dailyGoal; // water, protein, sleep, steps
  const goalPoints = Math.round((maxPoints * WIN_SHARE) / 10) * 10;
  return {
    start, end, days, breakdown, points, maxPoints, goalPoints,
    workouts: workouts.length, minutes,
    won: points >= goalPoints,
    pct: Math.min(100, Math.round((points / goalPoints) * 100)),
    daysLeft: asOf && asOf >= start && asOf <= end ? daysBetween(asOf, end) : 0,
    workoutsToGo: Math.max(0, profile.weekly_target - workouts.length),
    waterDays: count('waterHit'), proteinDays: count('proteinHit'), sleepDays: count('sleepHit'), stepsDays: count('stepsHit'),
  };
}

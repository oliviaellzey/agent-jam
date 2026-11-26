// One-time conversion of Pulse v1 data (one localStorage blob) into the v2 tables.

const V1_CARDIO = { run: 'run', ride: 'bike', walk: 'walk', hike: 'walk', swim: 'swim', row: 'other' };
const ML_PER_OZ = 29.5735;

/**
 * Copy v1 data into an empty v2 store. v1 saves are version 1 (water in ml) or
 * version 2 (water in oz). Returns counts of what was moved.
 */
export function migrateV1(store, v1) {
  if (!v1 || typeof v1 !== 'object') return null;
  const counts = { workouts: 0, meals: 0, water: 0, sleep: 0 };
  const g = v1.goals || {};
  const waterOz = g.waterOz ?? (g.waterMl != null ? (g.waterMl === 2500 ? 84 : Math.round(g.waterMl / ML_PER_OZ)) : 84);
  const p = store.profile();
  store.update('profile', p.id, {
    weekly_target: g.workoutsPerWeek ?? p.weekly_target,
    minutes_target: g.minutesPerWeek ?? p.minutes_target,
    water_oz: waterOz,
    protein_g: g.proteinG ?? p.protein_g,
    calories_kcal: g.caloriesKcal ?? p.calories_kcal,
    sleep_h: g.sleepH ?? p.sleep_h,
  });

  for (const w of Array.isArray(v1.workouts) ? v1.workouts : []) {
    try {
      const minutes = Number(w.durationMin) || null;
      const row = store.insert('workouts', {
        date: w.date, name: w.title || null, notes: w.notes || null, duration_min: minutes,
        source: w.stravaId ? 'strava' : 'v1', strava_id: w.stravaId || null,
      });
      const activity = V1_CARDIO[w.type];
      if (activity && minutes) {
        store.insert('cardio', { workout_id: row.id, activity_type: activity, duration_min: minutes, distance_km: w.distanceKm ?? null, avg_hr: w.avgHr ?? null });
      }
      counts.workouts++;
    } catch { /* skip a broken v1 row rather than fail the whole move */ }
  }
  for (const m of Array.isArray(v1.meals) ? v1.meals : []) {
    try { store.insert('meals', { date: m.date, name: m.name, kcal: m.kcal, protein_g: m.proteinG, slot: m.slot }); counts.meals++; } catch { /* skip */ }
  }
  const mlWater = (v1.version ?? 1) < 2;
  for (const [date, amount] of Object.entries(v1.water || {})) {
    const oz = mlWater ? Math.round((Number(amount) || 0) / ML_PER_OZ) : Number(amount) || 0;
    try { if (oz > 0) { store.upsertByDate('water', date, { oz }); counts.water++; } } catch { /* skip */ }
  }
  for (const [date, night] of Object.entries(v1.sleep || {})) {
    try {
      store.upsertByDate('recovery_logs', date, { sleep_hours: night?.hours ?? null, feel_score: v1.checkins?.[date]?.energy ?? null });
      counts.sleep++;
    } catch { /* skip */ }
  }
  if (v1.strava?.lastSync) store.setSetting('strava_last_sync', v1.strava.lastSync);
  if (v1.strava?.lastActivityDate) store.setSetting('strava_last_activity_date', v1.strava.lastActivityDate);
  return counts;
}

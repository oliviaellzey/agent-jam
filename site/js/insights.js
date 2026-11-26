// "What to do next": a few plain suggestions from a week's numbers vs the week before.
// Simple rules on your own data; never medical advice.

/**
 * cur/prev: weekStats() results; pts: weekPoints(); profile: store profile.
 * Returns up to 3 short strings, most useful first.
 */
export function weekInsights(cur, prev, pts, profile, { complete = true } = {}) {
  const out = [];
  const short = profile.weekly_target - cur.workouts;
  if (short > 0) {
    out.push(complete
      ? `You were ${short} workout${short === 1 ? '' : 's'} short of your ${profile.weekly_target}-a-week target. Try scheduling sessions on set days next week.`
      : `${short} more workout${short === 1 ? '' : 's'} to hit your target this week.`);
  } else if (cur.workouts > 0) {
    out.push(`Target met: ${cur.workouts} workout${cur.workouts === 1 ? '' : 's'}. Keep the same rhythm next week.`);
  }
  if (prev && prev.volume_kg > 0 && cur.volume_kg > 0) {
    const change = (cur.volume_kg - prev.volume_kg) / prev.volume_kg;
    if (change > 0.25) out.push('Volume jumped more than 25% on last week. Consider holding steady next week before adding more.');
    else if (change < -0.25 && complete) out.push('Volume dropped more than 25% on last week. If that wasn\'t a planned easy week, aim to get back to your usual sets.');
  }
  if (cur.avg_rpe != null && cur.avg_rpe >= 8.5) out.push(`Average effort was high (RPE ${Math.round(cur.avg_rpe * 10) / 10}). Mixing in an easier session can help you keep training consistently.`);
  if (cur.avg_sleep != null && cur.avg_sleep < profile.sleep_h - 0.5) out.push(`Sleep averaged ${Math.floor(cur.avg_sleep)}h ${String(Math.round((cur.avg_sleep % 1) * 60)).padStart(2, '0')}, below your ${profile.sleep_h}h goal.`);
  if (pts && complete && pts.waterDays <= 2) out.push(`Water goal hit on ${pts.waterDays} of 7 days. Keeping a bottle nearby makes it easier.`);
  if (!cur.workouts && !out.length) out.push('No workouts logged this week.');
  return out.slice(0, 3);
}

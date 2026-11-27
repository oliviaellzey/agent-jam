// Weekly summary (F9): pick a week, see its numbers vs the week before, records set,
// what you did, and a few suggestions for next week.
import { store } from '../data.js';
import { esc, fmtShort, fmtH, delta, round1 } from '../ui.js';
import { units, fmtMin } from '../fmt.js';
import { today, weekStart, addDays } from '../dates.js';
import { weekStats } from '../calc.js';
import { weekPoints } from '../points.js';
import { historyList, latestRecords } from '../queries.js';
import { weekInsights } from '../insights.js';
import { workoutRow } from './history.js';

export function render(route) {
  const t = today();
  const thisWeek = weekStart(t);
  let start = route.arg && /^\d{4}-\d{2}-\d{2}$/.test(route.arg) ? weekStart(route.arg) : thisWeek;
  if (start > thisWeek) start = thisWeek;
  const prevStart = addDays(start, -7);
  const end = addDays(start, 6);
  const p = store.profile();
  const un = units(p);
  const current = start === thisWeek;
  const cur = weekStats(store.t, start, p.weekly_target);
  const prev = weekStats(store.t, prevStart, p.weekly_target);
  const pts = weekPoints(store.t, p, start, current ? t : undefined);
  const workouts = historyList(store, { from: start, to: end });
  const prs = latestRecords(store, { since: start, limit: 20 }).filter((r) => r.date <= end);
  const tips = weekInsights(cur, prev, pts, p, { complete: !current });
  const row = (label, value, d) => `<tr><th scope="row">${label}</th><td class="num"><b>${value}</b></td><td class="num">${d || ''}</td></tr>`;
  return `<div class="page-head"><a class="back" href="#today" aria-label="Back to Today">←</a><h1>Week recap</h1></div>
  <div class="week-pick">
    <a class="btn small" href="#summary/${prevStart}" aria-label="Previous week">← Prev</a>
    <div class="grow"><b>${fmtShort(start)} – ${fmtShort(end)}</b><div class="small muted">${current ? 'This week so far' : start === addDays(thisWeek, -7) ? 'Last week' : ''}</div></div>
    ${current ? '<span class="btn small ghost" aria-disabled="true" style="opacity:.4">Next →</span>' : `<a class="btn small" href="#summary/${addDays(start, 7)}" aria-label="Next week">Next →</a>`}
  </div>
  <section class="score${pts.won ? ' won' : ''}" aria-label="Points">
    <div class="score-row"><div class="side"><div class="label">Points</div><div class="big num">${pts.points}</div></div><div class="side right"><div class="label">${pts.won ? 'Won 🏆' : 'Goal'}</div><div class="big num">${pts.goalPoints}</div></div></div>
  </section>
  ${tips.length ? `<h2 class="section-title">Next week</h2><ul class="tips">${tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  <h2 class="section-title">Numbers <small>vs ${fmtShort(prevStart)} week</small></h2>
  <div class="card"><table class="data recap"><tbody>
    ${row('Workouts', `${cur.workouts} / ${p.weekly_target}${cur.met ? ' ✓' : ''}`, delta(cur.workouts, prev.workouts))}
    ${row('Minutes', fmtMin(cur.minutes), delta(cur.minutes, prev.minutes, { unit: ' min' }))}
    ${row('Volume', un.volumeStr(cur.volume_kg), delta(cur.volume_kg, prev.volume_kg || null, { asPct: true }))}
    ${row('Avg effort', cur.avg_rpe != null ? `RPE ${round1(cur.avg_rpe)}` : '—', delta(cur.avg_rpe, prev.avg_rpe, { better: 'none' }))}
    ${row('Distance', un.distStr(cur.distance_km, 1), delta(un.dist(cur.distance_km, 1), un.dist(prev.distance_km, 1) || null, { unit: ` ${un.d}` }))}
    ${row('Avg sleep', cur.avg_sleep != null ? `${fmtH(cur.avg_sleep)} (${cur.sleep_nights} nights)` : '—', delta(cur.avg_sleep, prev.avg_sleep, { unit: ' h' }))}
    ${row('Weight, 7-day avg', cur.weight_avg_kg != null ? un.weightStr(cur.weight_avg_kg) : '—', delta(un.weight(cur.weight_avg_kg), un.weight(prev.weight_avg_kg), { unit: ` ${un.w}`, better: 'none' }))}
    ${row('Water goal days', `${pts.waterDays} / 7`, '')}
    ${row('Protein goal days', `${pts.proteinDays} / 7`, '')}
    ${row('Steps', cur.avg_steps != null ? `${Math.round(cur.avg_steps).toLocaleString()} a day` : '—', delta(cur.steps_total || null, prev.steps_total || null, { asPct: true }))}
    ${row('Step goal days', `${pts.stepsDays} / 7`, '')}
  </tbody></table></div>
  ${prs.length ? `<h2 class="section-title">Records 🏆</h2><ul class="list">${prs.map((r) => `<li><a class="item rowlink" href="#exercise/${r.exercise_id}"><span class="grow"><div class="title">${esc(r.exercise)}</div><div class="sub">${fmtShort(r.date)}</div></span><span class="right-num"><b>${un.weight(r.weight_kg)}</b> <small>${un.w} × ${r.reps}</small></span></a></li>`).join('')}</ul>` : ''}
  <h2 class="section-title">Workouts</h2>
  ${workouts.length ? `<ul class="list">${workouts.map(workoutRow).join('')}</ul>` : '<div class="empty">No workouts this week.</div>'}`;
}

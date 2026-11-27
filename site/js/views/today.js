// Today (dashboard, F8): weekly points scoreboard, start workout, this week's stats
// with change vs last week, weight trend, latest records, today's goals, streak.
import { store } from '../data.js';
import { esc, bar, plural, fmtDate, fmtShort, fmtH, delta, round1, toast } from '../ui.js';
import { units, fmtMin } from '../fmt.js';
import { today, weekStart, addDays } from '../dates.js';
import { weekStats, movingAverage, weeklyConsistency } from '../calc.js';
import { weekPoints, waterOn, proteinOn, POINTS, WIN_SHARE } from '../points.js';
import { lastStrengthWorkout, latestRecords } from '../queries.js';
import { sparkline, COLORS } from '../charts.js';
import { openSheet } from '../ui.js';
import { draftInProgress } from './log.js';
import { render as rerender } from '../app.js';
import { noticeHtml } from './strava.js';
import { noticeHtml as healthNotice } from './health-sync.js';
import { glassesToGo } from './fuel.js';

function goalRow(key, name, color, valueHtml, value, max, left, right, hit) {
  return `<div class="row" data-row="${key}">
    <div class="head"><span class="name"><span class="dot" style="background:${color}"></span>${name}</span><span class="val num">${valueHtml}</span></div>
    ${bar(value, max, color === 'var(--green)' ? '' : color, `${name}: ${value} of ${max}`)}
    <div class="foot"><span>${left}</span>${hit ? '<span class="won">✓ Goal hit</span>' : `<span>${right}</span>`}</div>
  </div>`;
}

export function render() {
  const t = today();
  const p = store.profile();
  const un = units(p);
  const thisWeek = weekStart(t);
  const lastWeek = addDays(thisWeek, -7);
  const pts = weekPoints(store.t, p, thisWeek, t);
  const cur = weekStats(store.t, thisWeek, p.weekly_target);
  // Compare with the same point last week (Mon → same weekday), not the whole week.
  const prev = weekStats(store.t, lastWeek, p.weekly_target, addDays(t, -7));
  const last = lastStrengthWorkout(store);
  const d = draftInProgress();

  let hint;
  if (pts.won) hint = '<b>Week won</b> 🏆 keep stacking points';
  else if (pts.workoutsToGo > 0) hint = `${plural(pts.daysLeft, 'day')} left · <b>${plural(pts.workoutsToGo, 'workout')}</b> to go`;
  else hint = `${plural(pts.daysLeft, 'day')} left · <b>${pts.goalPoints - pts.points} pts</b> to win`;

  // weight trend
  const weights = store.t.body_metrics.filter((b) => b.weight_kg != null).map((b) => ({ date: b.date, value: b.weight_kg }));
  const ma = movingAverage(weights);
  const recentMa = ma.filter((x) => x.date >= addDays(t, -27));
  const wNow = ma.at(-1);
  const wWeekAgo = ma.filter((x) => x.date <= addDays(t, -7)).at(-1);

  const prs = latestRecords(store, { since: addDays(t, -27), limit: 3 });
  const water = waterOn(store.t, t);
  const protein = proteinOn(store.t, t);
  const night = store.t.recovery_logs.find((r) => r.date === t);
  const streak = weeklyConsistency(store.t.workouts.map((w) => w.date), p.weekly_target, t, 8);
  const empty = !store.t.workouts.length;

  return `<div data-dashboard>
  ${healthNotice()}
  ${noticeHtml()}
  ${d ? `<div class="notice"><span class="ico" aria-hidden="true">⏸</span><span>Workout in progress${d.name ? `: ${esc(d.name)}` : ''}</span><a class="act" href="#log">Resume</a></div>` : ''}
  <section class="score${pts.won ? ' won' : ''}" aria-label="Weekly scoreboard">
    <div class="score-row">
      <div class="side"><div class="label">This week</div><div class="big num">${pts.points}</div><div class="sub">points</div></div>
      <div class="vs">VS</div>
      <div class="side right"><div class="label">Goal</div><div class="big num">${pts.goalPoints}</div><div class="sub">to win the week</div></div>
    </div>
    ${bar(pts.points, pts.goalPoints, '', 'Week progress')}
    <div class="hint"><span><b>${pts.pct}%</b> there · <button class="link-btn" data-action="how-points">How points work</button></span><span>${hint}</span></div>
  </section>

  <div class="cta">
    <a class="btn primary block big" href="#log">${d ? 'Resume workout' : '+ Start workout'}</a>
    <div class="two" style="margin-top:8px">
      ${last && !d ? `<a class="btn" href="#log?repeat=${last.id}">↻ Repeat ${esc(last.name || 'last')}</a>` : '<a class="btn" href="#templates">From template</a>'}
      <button class="btn" data-action="cardio-new">🏃 Log cardio</button>
    </div>
  </div>

  ${empty ? `<div class="empty">Welcome to Pulse! Start by logging a workout: tap <b>Start workout</b>, pick a template, and enter your sets.<br><br>Then add a weigh-in under <b>Recover</b> to see your trend here.</div>` : ''}

  <h2 class="section-title">This week <a class="link-btn" href="#summary">Week recap</a></h2>
  <p class="small muted pad" style="margin:-4px 0 8px">Arrows compare with the same point last week.</p>
  <div class="stats">
    <div class="stat"><div class="k">Workouts</div><div class="v">${cur.workouts}<small>/ ${p.weekly_target}</small></div>${bar(cur.workouts, p.weekly_target, '', 'Workouts vs target')}${delta(cur.workouts, prev.workouts)}</div>
    <div class="stat"><div class="k">Volume</div><div class="v">${un.volumeStr(cur.volume_kg).replace(` ${un.w}`, '')}<small>${un.w}</small></div><div class="small muted">weight × reps</div>${delta(cur.volume_kg, prev.volume_kg || null, { asPct: true })}</div>
    <div class="stat"><div class="k">Avg effort</div><div class="v">${cur.avg_rpe != null ? round1(cur.avg_rpe) : '—'}<small>RPE</small></div><div class="small muted">${cur.avg_rpe != null ? 'out of 10' : 'add RPE when logging'}</div>${delta(cur.avg_rpe, prev.avg_rpe, { better: 'none' })}</div>
    <div class="stat"><div class="k">Minutes</div><div class="v">${Math.round(cur.minutes)}<small>/ ${p.minutes_target}</small></div>${bar(cur.minutes, p.minutes_target, '', 'Minutes vs target')}${delta(cur.minutes, prev.minutes, { unit: ' min' })}</div>
    <div class="stat wide" data-stat="steps"><div class="row-between"><div class="grow"><div class="k">Steps</div><div class="v">${cur.avg_steps != null ? Math.round(cur.avg_steps).toLocaleString() : '—'}<small>a day avg</small></div></div>
      <div class="right-num"><b>${pts.stepsDays}</b><small> / 7</small><div class="sub">days at ${p.steps_goal.toLocaleString()}</div></div></div>
      ${bar(pts.stepsDays, 7, '', 'Days at step goal this week')}
      <div class="row-between"><span class="small muted">${cur.steps_total ? `${cur.steps_total.toLocaleString()} this week` : 'Sync from your iPhone or tap Steps below to add them'}</span>${delta(cur.steps_total || null, prev.steps_total || null, { asPct: true })}</div></div>
  </div>

  <div class="stats" style="margin-top:8px">
    <a class="stat" href="#recover/weight"><div class="k">Weight · 7-day avg</div>
      ${wNow ? `<div class="v">${un.weight(wNow.avg)}<small>${un.w}</small></div>${sparkline(recentMa.map((x) => x.avg), COLORS.weight)}
      <div class="small muted">${wWeekAgo ? `${wNow.avg <= wWeekAgo.avg ? '▼' : '▲'} ${Math.abs(un.weight(wNow.avg - wWeekAgo.avg))} ${un.w} in a week` : 'trend after a week of weigh-ins'}${p.target_weight_kg ? ` · ${Math.abs(un.weight(wNow.avg - p.target_weight_kg))} ${un.w} to target` : ''}</div>`
      : '<div class="v">—</div><div class="small muted">Tap to add a weigh-in</div>'}</a>
    <a class="stat" href="#recover/sleep"><div class="k">Last night's sleep</div>
      ${night?.sleep_hours != null ? `<div class="v">${fmtH(night.sleep_hours)}</div><div class="small muted">goal ${fmtH(p.sleep_h)}${cur.avg_sleep != null ? ` · week avg ${fmtH(cur.avg_sleep)}` : ''}</div>` : '<div class="v">—</div><div class="small muted">Tap to log sleep</div>'}</a>
  </div>

  <h2 class="section-title">Latest records <a class="link-btn" href="#exercise">All exercises</a></h2>
  ${prs.length ? `<ul class="list">${prs.map((r) => `<li><a class="item rowlink" href="#exercise/${r.exercise_id}"><span class="ico" aria-hidden="true">🏆</span>
    <span class="grow"><div class="title">${esc(r.exercise)}</div><div class="sub">${fmtDate(r.date)} · ${r.kinds.includes('e1rm') ? 'best est. 1RM' : `best for ${r.reps} reps`}</div></span>
    <span class="right-num"><b>${un.weight(r.weight_kg)}</b> <small>${un.w} × ${r.reps}</small></span></a></li>`).join('')}</ul>`
    : '<div class="empty">No new records in the last 4 weeks. Beat a previous best and it shows up here.</div>'}

  <h2 class="section-title">Today</h2>
  <div class="rows">
    ${goalRow('water', 'Hydration', 'var(--water)', `${Math.round(water)} <span class="of">/ ${p.water_oz} oz</span>`, water, p.water_oz, `${pts.waterDays}/7 days this week`, `<button class="link-btn" data-action="water" data-oz="8">+8 oz</button> · ${glassesToGo(p.water_oz - water)}`, water >= p.water_oz)}
    ${goalRow('protein', 'Protein', 'var(--food)', `${Math.round(protein)} <span class="of">/ ${p.protein_g} g</span>`, protein, p.protein_g, `${pts.proteinDays}/7 days this week`, `<button class="link-btn" data-action="meal-new">Add meal</button>`, protein >= p.protein_g)}
    ${goalRow('steps', 'Steps', 'var(--green)', `${(night?.steps ?? 0).toLocaleString()} <span class="of">/ ${p.steps_goal.toLocaleString()}</span>`, night?.steps ?? 0, p.steps_goal, `${pts.stepsDays}/7 days this week`, '<button class="link-btn" data-action="steps-edit">Enter</button> · <button class="link-btn" data-action="health-setup">Sync from iPhone</button>', (night?.steps ?? 0) >= p.steps_goal)}
    ${goalRow('sleep', 'Sleep', 'var(--sleep)', `${night?.sleep_hours != null ? fmtH(night.sleep_hours) : '—'} <span class="of">/ ${fmtH(p.sleep_h)}</span>`, night?.sleep_hours ?? 0, p.sleep_h, `${pts.sleepDays}/7 nights this week`, '<a class="link-btn" href="#recover/sleep">Log sleep</a>', night?.sleep_hours != null && night.sleep_hours >= p.sleep_h)}
  </div>

  ${p.show_streak ? `<div class="streak">
    <div class="big num">${streak.streak}</div>
    <div><div style="font-weight:600">${streak.streak === 1 ? 'week' : 'weeks'} in a row at ${p.weekly_target}+ workouts</div>
      <div class="weeks" role="img" aria-label="Last 8 weeks: ${streak.weeks.filter((w) => w.met).length} met the target">${streak.weeks.map((w) => `<i class="${w.current ? `now${w.met ? ' on' : ''}` : w.met ? '' : 'off'}" title="Week of ${fmtShort(w.start)}: ${w.count} workouts"></i>`).join('')}</div></div>
  </div>` : ''}
  </div>`;
}

export const actions = {
  'steps-edit': () => {
    const t = today();
    const cur = store.t.recovery_logs.find((r) => r.date === t)?.steps;
    openSheet('Steps today', `<form class="form" data-form="steps">
      <label>Steps<input type="number" name="steps" min="0" max="200000" inputmode="numeric" required value="${cur ?? ''}" autocomplete="off"></label>
      <p class="small muted" style="margin:0">Or sync them automatically from your iPhone: tap <b>Sync from iPhone</b> on the Steps row.</p>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">Save</button>
    </form>`, {
      steps: (f) => {
        store.upsertByDate('recovery_logs', t, { steps: f.steps === '' ? null : Number(f.steps) });
        const goal = store.profile().steps_goal;
        toast(Number(f.steps) >= goal ? '👟 Step goal hit · +20 pts' : 'Steps saved');
        rerender();
        return null;
      },
    });
  },
  'how-points': () => {
    const p = store.profile();
    const w = weekPoints(store.t, p, weekStart(today()), today());
    const b = w.breakdown;
    openSheet('How points work', `
      <div class="panel"><table class="data"><tbody>
        <tr><td>Each workout (up to ${p.weekly_target} a week)</td><td class="num"><b>${POINTS.workout}</b></td></tr>
        <tr><td>Hit your weekly minutes (${p.minutes_target})</td><td class="num"><b>${POINTS.minutesGoal}</b></td></tr>
        <tr><td>Each day you drink ${p.water_oz} oz of water</td><td class="num"><b>${POINTS.dailyGoal}</b></td></tr>
        <tr><td>Each day you eat ${p.protein_g} g of protein</td><td class="num"><b>${POINTS.dailyGoal}</b></td></tr>
        <tr><td>Each night you sleep ${fmtH(p.sleep_h)}</td><td class="num"><b>${POINTS.dailyGoal}</b></td></tr>
        <tr><td>Each day you walk ${p.steps_goal.toLocaleString()} steps</td><td class="num"><b>${POINTS.dailyGoal}</b></td></tr>
      </tbody></table></div>
      <p class="small muted">The most you can score this week is <b>${w.maxPoints}</b>. Reach ${Math.round(WIN_SHARE * 100)}% (<b>${w.goalPoints}</b>) to win the week. Change your goals in Settings (the ME button).</p>
      <div class="panel small num">This week: workouts ${b.workouts} · minutes ${b.minutes} · water ${b.water} · protein ${b.protein} · sleep ${b.sleep} · steps ${b.steps} = <b>${w.points}</b></div>`);
  },
};
export { fmtMin };

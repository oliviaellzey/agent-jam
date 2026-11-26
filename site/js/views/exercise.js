// Exercise progress (F5): list of exercises, and a page per exercise with charts of
// best set, estimated 1-rep max and weekly volume, personal records, and history.
import { store } from '../data.js';
import { esc, fmtDate, fmtShort } from '../ui.js';
import { units } from '../fmt.js';
import { today, addDays, weekStart } from '../dates.js';
import { personalRecords, sessionsFor, weeklyVolume, e1rm } from '../calc.js';
import { setsForExercise } from '../queries.js';
import { lineChart, barChart, COLORS } from '../charts.js';
import { render as rerender } from '../app.js';

const view = { metric: 'e1rm', weeks: 12 };
const METRICS = [['e1rm', 'Est. 1RM'], ['best', 'Best set'], ['volume', 'Weekly volume']];

function listPage() {
  const un = units(store.profile());
  const rows = [];
  for (const e of store.t.exercises) {
    if (e.type !== 'strength') continue;
    const sets = setsForExercise(store, e.id);
    if (!sets.length) continue;
    const pr = personalRecords(sets);
    rows.push({ e, last: sets.at(-1).date, pr, sessions: new Set(sets.map((s) => s.workout_id)).size });
  }
  rows.sort((a, b) => b.last.localeCompare(a.last));
  return `<div class="page-head"><a class="back" href="#train" aria-label="Back to Train">←</a><h1>Exercise progress</h1></div>
  ${rows.length ? `<ul class="list" style="margin-top:12px">${rows.map(({ e, last, pr, sessions }) => `<li><a class="item rowlink" href="#exercise/${e.id}">
    <span class="grow"><div class="title">${esc(e.name)}${e.archived ? ' <span class="tag">archived</span>' : ''}</div><div class="sub">${sessions} session${sessions === 1 ? '' : 's'} · last ${fmtShort(last)}</div></span>
    <span class="right-num"><b>${pr.bestE1rm ? un.weight(pr.bestE1rm.value, 0) : un.weight(pr.heaviest?.weight_kg ?? 0, 0)}</b> <small>${un.w}</small><div class="sub">${pr.bestE1rm ? 'est. 1RM' : 'best'}</div></span>
  </a></li>`).join('')}</ul>` : '<div class="empty" style="margin-top:12px">No strength sets yet. Log a workout and each exercise gets its own progress page here.</div>'}`;
}

export function render(route) {
  if (!route.arg) return listPage();
  const e = store.get('exercises', route.arg);
  if (!e) return '<div class="page-head"><a class="back" href="#exercise" aria-label="Back">←</a><h1>Not found</h1></div><div class="empty">That exercise no longer exists.</div>';
  const un = units(store.profile());
  const sets = setsForExercise(store, e.id);
  const pr = personalRecords(sets);
  const sessions = sessionsFor(sets);
  const repRows = Object.entries(pr.byReps).map(([r, v]) => [Number(r), v]).filter(([r]) => r <= 12).sort((a, b) => a[0] - b[0]);
  const byWorkout = [];
  for (const s of sets) { let g = byWorkout.find((x) => x.workout_id === s.workout_id); if (!g) byWorkout.push((g = { workout_id: s.workout_id, date: s.date, sets: [] })); g.sets.push(s); }
  byWorkout.reverse();
  return `<div class="page-head"><a class="back" href="#exercise" aria-label="All exercises">←</a><h1>${esc(e.name)}</h1></div>
  <p class="small muted pad">${esc(e.muscle_group)} · ${sessions.length} session${sessions.length === 1 ? '' : 's'}${e.archived ? ' · archived' : ''}</p>
  ${!sets.length ? '<div class="empty">No sets logged for this exercise yet.</div>' : `
  <div class="stats" style="margin-top:12px">
    <div class="stat"><div class="k">Best est. 1RM</div><div class="v">${pr.bestE1rm ? un.weight(pr.bestE1rm.value) : '—'}<small>${un.w}</small></div><div class="small muted">${pr.bestE1rm ? `${un.weight(pr.bestE1rm.weight_kg)} × ${pr.bestE1rm.reps} · ${fmtShort(pr.bestE1rm.date)}` : 'needs a set of 12 reps or fewer'}</div></div>
    <div class="stat"><div class="k">Heaviest set</div><div class="v">${un.weight(pr.heaviest.weight_kg)}<small>${un.w}</small></div><div class="small muted">× ${pr.heaviest.reps} · ${fmtShort(pr.heaviest.date)}</div></div>
  </div>
  <div class="card" style="margin-top:12px">
    <div class="chips plain wrap" role="group" aria-label="Chart">${METRICS.map(([k, l]) => `<button class="chip" data-action="ex-metric" data-value="${k}" aria-pressed="${view.metric === k}">${l}</button>`).join('')}</div>
    <div class="segmented range" role="group" aria-label="Time range" style="margin-top:8px">${[[12, '12w'], [52, '1y'], [0, 'All']].map(([w, l]) => `<button class="chip" data-action="ex-weeks" data-value="${w}" aria-pressed="${view.weeks === w}">${l}</button>`).join('')}</div>
    <div class="chart" id="chart-ex"></div>
  </div>
  <h2 class="section-title">Personal records</h2>
  <div class="card"><table class="data pr-table"><thead><tr><th>Reps</th><th class="num">Heaviest (${un.w})</th><th class="num">Est. 1RM</th><th class="num">Date</th></tr></thead><tbody>
    ${repRows.map(([r, v]) => `<tr${pr.bestE1rm && pr.bestE1rm.reps === r && pr.bestE1rm.weight_kg === v.weight_kg ? ' class="best"' : ''}><td>${r}</td><td class="num">${un.weight(v.weight_kg)}</td><td class="num">${e1rm(v.weight_kg, r) ? un.weight(e1rm(v.weight_kg, r)) : '—'}</td><td class="num">${fmtShort(v.date)}</td></tr>`).join('')}
  </tbody></table>${pr.bestE1rm ? `<p class="small muted" style="margin:8px 0 0">★ Best estimated 1-rep max: <b>${un.weight(pr.bestE1rm.value)} ${un.w}</b> from ${un.weight(pr.bestE1rm.weight_kg)} × ${pr.bestE1rm.reps}. Estimated with weight × (1 + reps ÷ 30), for sets of 12 reps or fewer.</p>` : ''}</div>
  <h2 class="section-title">History</h2>
  <ul class="list">${byWorkout.map((g) => `<li><a class="item rowlink" href="#log/${g.workout_id}">
    <span class="grow"><div class="title">${fmtDate(g.date)}</div><div class="sub">${g.sets.map((s) => `${s.weight_kg ? un.weight(s.weight_kg) : 'BW'}×${s.reps}${s.rpe ? ` @${s.rpe}` : ''}`).join(', ')}</div></span></a></li>`).join('')}</ul>`}`;
}

export function mount(route) {
  if (!route.arg) return;
  const el = document.getElementById('chart-ex');
  if (!el) return;
  const e = store.get('exercises', route.arg);
  const un = units(store.profile());
  const sets = setsForExercise(store, e.id);
  const from = view.weeks ? addDays(today(), -7 * view.weeks + 1) : sets[0].date;
  if (view.metric === 'volume') {
    const vol = weeklyVolume(sets.filter((s) => s.date >= weekStart(from)));
    const bars = [];
    for (let w = weekStart(from); w <= weekStart(today()); w = addDays(w, 7)) bars.push({ x: w, label: fmtShort(w), full: `Week of ${fmtShort(w)}`, y: Math.round(un.weight(vol[w] || 0, 0)) });
    barChart(el, { bars, color: COLORS.volume, unit: un.w, fmtY: (y) => `${y.toLocaleString()} ${un.w}`, label: `${e.name} weekly volume`, yName: `Volume (${un.w})` });
  } else {
    const ss = sessionsFor(sets).filter((s) => s.date >= from);
    const key = view.metric === 'e1rm' ? 'e1rm' : 'best_kg';
    const points = ss.filter((s) => s[key] != null && s[key] > 0).map((s) => ({ x: s.date, y: un.weight(s[key]) }));
    lineChart(el, {
      label: `${e.name} ${view.metric === 'e1rm' ? 'estimated 1-rep max' : 'best set'}`, unit: un.w, from, to: today(),
      series: [{ name: view.metric === 'e1rm' ? 'Est. 1RM' : 'Best set', color: view.metric === 'e1rm' ? COLORS.e1rm : COLORS.best, points }],
      empty: view.metric === 'e1rm' ? 'No sets of 12 reps or fewer in this range.' : 'No sets in this range.',
    });
  }
}

export const actions = {
  'ex-metric': (el) => { view.metric = el.dataset.value; rerender(); },
  'ex-weeks': (el) => { view.weeks = Number(el.dataset.value); rerender(); },
};

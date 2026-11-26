// History: every workout newest first, filterable by date range and exercise; tap to edit.
import { store } from '../data.js';
import { esc, fmtDate } from '../ui.js';
import { units, fmtMin, ACTIVITY_LABELS } from '../fmt.js';
import { historyList, workoutSummary } from '../queries.js';
import { workoutMinutes } from '../calc.js';
import { render as rerender } from '../app.js';

const PAGE = 40;
const filters = { from: '', to: '', exerciseId: '', limit: PAGE };

/** One workout as a list row (also used on Today and Train). */
export function workoutRow(w) {
  const un = units(store.profile());
  const s = workoutSummary(store, w);
  const mins = workoutMinutes(w, store.t.cardio);
  let icon = '🏋️';
  let detail = `${s.exercises} exercise${s.exercises === 1 ? '' : 's'} · ${s.sets} sets`;
  if (s.kind === 'cardio') {
    icon = ACTIVITY_LABELS[s.cardio.activity_type][1];
    detail = [s.cardio.distance_km ? un.distStr(s.cardio.distance_km) : null, s.cardio.avg_hr ? `♥ ${s.cardio.avg_hr}` : null].filter(Boolean).join(' · ') || ACTIVITY_LABELS[s.cardio.activity_type][0];
  } else if (s.kind === 'other') { icon = '⏱️'; detail = 'Activity'; }
  const title = w.name || (s.kind === 'cardio' ? ACTIVITY_LABELS[s.cardio.activity_type][0] : 'Workout');
  const action = s.kind === 'strength' ? `data-action="go" data-to="#log/${w.id}"` : `data-action="cardio-edit" data-id="${w.id}"`;
  return `<li><button class="item" ${action} aria-label="${esc(title)}, ${fmtDate(w.date)}">
    <span class="ico" aria-hidden="true">${icon}</span>
    <span class="grow"><div class="title">${esc(title)}</div><div class="sub">${fmtDate(w.date)}${mins ? ` · ${fmtMin(mins)}` : ''} · ${esc(detail)}</div></span>
    ${w.strava_id ? '<span class="tag strava">via Strava</span>' : ''}
  </button></li>`;
}

export function render() {
  const used = new Set(store.t.workout_exercises.map((we) => we.exercise_id));
  const exercises = store.t.exercises.filter((e) => used.has(e.id)).sort((a, b) => a.name.localeCompare(b.name));
  const all = historyList(store, { from: filters.from || null, to: filters.to || null, exerciseId: filters.exerciseId ? Number(filters.exerciseId) : null });
  const rows = all.slice(0, filters.limit);
  const filtered = filters.from || filters.to || filters.exerciseId;
  // group by month
  let lastMonth = '';
  const items = rows.map((w) => {
    const m = w.date.slice(0, 7);
    const head = m !== lastMonth ? `<li class="month">${new Date(`${m}-15T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</li>` : '';
    lastMonth = m;
    return head + workoutRow(w);
  }).join('');
  return `<div class="page-head"><a class="back" href="#train" aria-label="Back to Train">←</a><h1>History</h1></div>
  <form class="filters card" data-history-filters>
    <div class="two">
      <label>From<input type="date" name="from" value="${esc(filters.from)}"></label>
      <label>To<input type="date" name="to" value="${esc(filters.to)}"></label>
    </div>
    <label>Exercise<select name="exerciseId"><option value="">Any exercise</option>${exercises.map((e) => `<option value="${e.id}" ${String(e.id) === String(filters.exerciseId) ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
    ${filtered ? '<button type="button" class="link-btn" data-action="history-clear">Clear filters</button>' : ''}
  </form>
  <p class="small muted pad">${all.length} workout${all.length === 1 ? '' : 's'}${filtered ? ' match' : ''}</p>
  ${rows.length ? `<ul class="list">${items}</ul>` : `<div class="empty">${filtered ? 'No workouts match these filters.' : 'No workouts yet. Log your first one from the Train tab.'}</div>`}
  ${all.length > rows.length ? '<div class="cta"><button class="btn block" data-action="history-more">Show more</button></div>' : ''}`;
}

export function mount() {
  const form = document.querySelector('[data-history-filters]');
  form?.addEventListener('change', () => {
    const f = Object.fromEntries(new FormData(form));
    Object.assign(filters, { from: f.from, to: f.to, exerciseId: f.exerciseId, limit: PAGE });
    rerender();
  });
}

export const actions = {
  'history-more': () => { filters.limit += PAGE; rerender(); },
  'history-clear': () => { Object.assign(filters, { from: '', to: '', exerciseId: '', limit: PAGE }); rerender(); },
};

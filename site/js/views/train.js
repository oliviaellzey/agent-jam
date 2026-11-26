// Train tab: start a workout (empty, repeat last, or from a template), log cardio,
// Strava, and links to history, templates and exercise progress.
import { store } from '../data.js';
import { esc, fmtDate } from '../ui.js';
import { lastStrengthWorkout, historyList } from '../queries.js';
import { draftInProgress } from './log.js';
import { workoutRow } from './history.js';
import { card as stravaCard, noticeHtml } from './strava.js';

export function render() {
  const d = draftInProgress();
  const last = lastStrengthWorkout(store);
  const tpls = store.t.templates;
  const recent = historyList(store).slice(0, 5);
  return `
  ${noticeHtml()}
  ${d ? `<div class="notice"><span class="ico" aria-hidden="true">⏸</span><span>Workout in progress${d.name ? `: ${esc(d.name)}` : ''}</span><a class="act" href="#log">Resume</a></div>` : ''}
  <div class="cta">
    <a class="btn primary block big" href="#log">${d ? 'Resume workout' : '+ Start workout'}</a>
    ${last && !d ? `<a class="btn block" href="#log?repeat=${last.id}" style="margin-top:8px">↻ Repeat last: ${esc(last.name || 'workout')} · ${fmtDate(last.date)}</a>` : ''}
    <button class="btn block" data-action="cardio-new" style="margin-top:8px">🏃 Log cardio</button>
  </div>
  ${tpls.length ? `<h2 class="section-title">Templates <a class="link-btn" href="#templates">Manage</a></h2>
  <div class="chips plain wrap pad">${tpls.map((t) => `<a class="chip" href="#log?template=${t.id}">${esc(t.name)}</a>`).join('')}</div>` : ''}
  <div class="pad link-row"><a class="btn block" href="#exercise">📈 Exercise progress</a><a class="btn block" href="#history">🗂 History</a></div>
  <h2 class="section-title">Recent <a class="link-btn" href="#history">See all</a></h2>
  ${recent.length ? `<ul class="list">${recent.map(workoutRow).join('')}</ul>` : '<div class="empty">No workouts yet. Tap <b>Start workout</b> or <b>Log cardio</b> to log your first.</div>'}
  <h2 class="section-title">Strava</h2>
  ${stravaCard()}`;
}

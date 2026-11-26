// Train tab: start a workout (empty, repeat last, or from a template), log cardio,
// Strava, and links to history, templates and exercise progress.
import { store } from '../data.js';
import { esc, fmtDate } from '../ui.js';
import { lastStrengthWorkout } from '../queries.js';
import { draftInProgress } from './log.js';

/** Extra sections other milestones add to the Train tab (cardio, history, Strava…). */
export const sections = [];

export function render() {
  const d = draftInProgress();
  const last = lastStrengthWorkout(store);
  const tpls = store.t.templates;
  return `
  ${d ? `<div class="notice"><span class="ico" aria-hidden="true">⏸</span><span>Workout in progress${d.name ? `: ${esc(d.name)}` : ''}</span><a class="act" href="#log">Resume</a></div>` : ''}
  <div class="cta">
    <a class="btn primary block big" href="#log">${d ? 'Resume workout' : '+ Start workout'}</a>
    ${last && !d ? `<a class="btn block" href="#log?repeat=${last.id}" style="margin-top:8px">↻ Repeat last: ${esc(last.name || 'workout')} · ${fmtDate(last.date)}</a>` : ''}
  </div>
  ${tpls.length ? `<h2 class="section-title">Templates <a class="link-btn" href="#templates">Manage</a></h2>
  <div class="chips plain wrap pad">${tpls.map((t) => `<a class="chip" href="#log?template=${t.id}">${esc(t.name)}</a>`).join('')}</div>` : ''}
  ${sections.map((fn) => fn()).join('')}`;
}

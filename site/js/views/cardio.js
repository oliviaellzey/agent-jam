// Log cardio / other activity (F3): a short form in a bottom sheet.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, num } from '../ui.js';
import { units, ACTIVITY_LABELS } from '../fmt.js';
import { today } from '../dates.js';
import { ACTIVITY_TYPES } from '../store.js';
import { saveCardio, workoutDetail } from '../queries.js';
import { render as rerender } from '../app.js';

export function openCardio(id = null) {
  const un = units(store.profile());
  const w = id ? workoutDetail(store, id) : null;
  const c = w?.cardio[0] || {};
  const act = c.activity_type || 'run';
  openSheet(w ? 'Edit activity' : 'Log cardio', `
    <form class="form" data-form="cardio">
      ${w?.strava_id ? '<p class="small muted" style="margin:0">Imported from Strava. Your edits are kept on future syncs.</p>' : ''}
      <div class="segmented act-grid" role="radiogroup" aria-label="Activity">
        ${ACTIVITY_TYPES.map((a) => `<label class="seg"><input type="radio" name="activity_type" value="${a}" ${a === act ? 'checked' : ''}><span><span aria-hidden="true">${ACTIVITY_LABELS[a][1]}</span> ${ACTIVITY_LABELS[a][0]}</span></label>`).join('')}
      </div>
      <div class="two">
        <label>Duration (min)<input type="number" name="duration_min" min="1" max="1440" inputmode="numeric" required value="${esc(c.duration_min ?? w?.duration_min ?? '')}"></label>
        <label>Distance (${un.d}, optional)<input type="number" name="distance" min="0" step="0.01" inputmode="decimal" value="${c.distance_km != null ? un.dist(c.distance_km) : ''}"></label>
      </div>
      <div class="two">
        <label>Avg heart rate (optional)<input type="number" name="avg_hr" min="30" max="250" inputmode="numeric" value="${esc(c.avg_hr ?? '')}" placeholder="bpm"></label>
        <label>Effort, RPE (optional)<input type="number" name="rpe" min="1" max="10" step="0.5" inputmode="decimal" value="${esc(c.rpe ?? w?.overall_rpe ?? '')}" placeholder="1–10"></label>
      </div>
      <div class="two">
        <label>Date<input type="date" name="date" required max="${today()}" value="${esc(w?.date || today())}"></label>
        <label>Name (optional)<input name="name" maxlength="120" value="${esc(w?.name || '')}" placeholder="e.g. Easy run"></label>
      </div>
      <label>How did it feel?<textarea name="notes" placeholder="Optional notes">${esc(w?.notes || '')}</textarea></label>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block big">${w ? 'Save changes' : 'Save activity'}</button>
      ${w ? `<button type="button" class="btn danger block" data-action="cardio-delete" data-id="${w.id}">Delete</button>` : ''}
    </form>`, {
    cardio: (f) => {
      saveCardio(store, {
        id: w?.id, date: f.date, activity_type: f.activity_type, duration_min: num(f.duration_min),
        distance_km: un.toKm(num(f.distance)), avg_hr: num(f.avg_hr), rpe: num(f.rpe), name: f.name, notes: f.notes,
      });
      toast(w ? 'Activity updated' : 'Activity saved 💪');
      rerender();
      return null;
    },
  });
}

export const actions = {
  'cardio-new': () => openCardio(),
  'cardio-edit': (el) => openCardio(Number(el.dataset.id)),
  'cardio-delete': (el) => {
    if (!confirm('Delete this activity?')) return;
    store.remove('workouts', Number(el.dataset.id));
    closeSheet(); toast('Activity deleted'); rerender();
  },
};

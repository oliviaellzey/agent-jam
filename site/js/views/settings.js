// Settings: goal & profile (F1), exercise library (F4), theme, data export/import and reset.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, num } from '../ui.js';
import { units, GOAL_LABELS } from '../fmt.js';
import { GOALS, MUSCLE_GROUPS } from '../store.js';
import { render as rerender, go } from '../app.js';
import { exportPanel, dataActions } from './data-io.js';
import { card as healthCard } from './health-sync.js';

let showArchived = false;
let libFilter = '';

export function applyTheme(pref) {
  try { localStorage.setItem('pulse.theme', pref); } catch { /* fine */ }
  const t = pref === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f4f4f2' : '#000000');
}

export function init() { applyTheme(store.profile().theme); }

function profileForm() {
  const p = store.profile();
  const u = units(p);
  const seg = (name, options, value) => `<div class="segmented" role="radiogroup" aria-label="${name}">${options.map(([v, l]) => `<label class="seg"><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  return `
  <form class="form card" data-inline-form="profile">
    <div class="field">Main goal
      <div class="goal-grid" role="radiogroup" aria-label="Main goal">${GOALS.map((g) => `<label class="seg"><input type="radio" name="goal" value="${g}" ${g === p.goal ? 'checked' : ''}><span>${GOAL_LABELS[g]}</span></label>`).join('')}</div>
    </div>
    <div class="two">
      <label>Workouts per week<input type="number" name="weekly_target" min="1" max="14" inputmode="numeric" required value="${p.weekly_target}"></label>
      <label>Target weight (<span data-unit-label>${u.w}</span>, optional)<input type="number" name="target_weight" min="1" step="0.1" inputmode="decimal" value="${p.target_weight_kg != null ? u.weight(p.target_weight_kg) : ''}"></label>
    </div>
    <div class="two">
      <div class="field">Weight unit${seg('weight_unit', [['lb', 'lb'], ['kg', 'kg']], p.weight_unit)}</div>
      <div class="field">Distance unit${seg('distance_unit', [['mi', 'mi'], ['km', 'km']], p.distance_unit)}</div>
    </div>
    <details class="more">
      <summary>Daily goals: minutes, hydration, nutrition, sleep, steps</summary>
      <div class="two">
        <label>Minutes per week<input type="number" name="minutes_target" min="10" max="3000" step="10" inputmode="numeric" required value="${p.minutes_target}"></label>
        <label>Hydration per day (oz)<input type="number" name="water_oz" min="8" max="300" inputmode="numeric" required value="${p.water_oz}"></label>
      </div>
      <div class="two">
        <label>Protein per day (g)<input type="number" name="protein_g" min="10" max="400" inputmode="numeric" required value="${p.protein_g}"></label>
        <label>Calories per day<input type="number" name="calories_kcal" min="800" max="8000" step="50" inputmode="numeric" required value="${p.calories_kcal}"></label>
      </div>
      <div class="two">
        <label>Carbs per day (g)<input type="number" name="carbs_g" min="10" max="1000" inputmode="numeric" required value="${p.carbs_g}"></label>
        <label>Fat per day (g)<input type="number" name="fat_g" min="5" max="400" inputmode="numeric" required value="${p.fat_g}"></label>
      </div>
      <div class="two">
        <label>Fiber per day (g)<input type="number" name="fiber_g" min="1" max="150" inputmode="numeric" required value="${p.fiber_g}"></label>
        <label>Sleep per night (hours)<input type="number" name="sleep_h" min="4" max="12" step="0.25" inputmode="decimal" required value="${p.sleep_h}"></label>
      </div>
      <div class="two">
        <label>Steps per day<input type="number" name="steps_goal" min="500" max="100000" step="500" inputmode="numeric" required value="${p.steps_goal}"></label>
      </div>
    </details>
    <div class="field">Appearance${seg('theme', [['dark', 'Dark'], ['light', 'Light'], ['system', 'Match phone']], p.theme)}</div>
    <label class="check"><input type="checkbox" name="show_streak" ${p.show_streak ? 'checked' : ''}> Show my weekly streak</label>
    <div class="form-error" role="alert"></div>
    <button class="btn primary block">Save</button>
  </form>`;
}

function library() {
  const q = libFilter.toLowerCase();
  const rows = store.t.exercises
    .filter((e) => (showArchived ? e.archived : !e.archived) && (!q || e.name.toLowerCase().includes(q) || e.muscle_group.includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const archivedCount = store.t.exercises.filter((e) => e.archived).length;
  return `
  <div class="card">
    <div class="row-between"><input type="search" class="search" placeholder="Search exercises" aria-label="Search exercises" value="${esc(libFilter)}" data-input="lib-filter">
      <button class="btn primary" data-action="exercise-new">+ Add</button></div>
    <div class="chips plain" role="group" aria-label="Show">
      <button class="chip" data-action="lib-archived" data-value="0" aria-pressed="${!showArchived}">Active</button>
      <button class="chip" data-action="lib-archived" data-value="1" aria-pressed="${showArchived}">Archived (${archivedCount})</button>
    </div>
  </div>
  ${rows.length ? `<ul class="list">${rows.map((e) => `<li><button class="item" data-action="exercise-edit" data-id="${e.id}">
      <span class="grow"><div class="title">${esc(e.name)}</div><div class="sub">${esc(e.muscle_group)} · ${e.type}</div></span>
      <span class="tag">Edit</span></button></li>`).join('')}</ul>`
    : `<div class="empty">${showArchived ? 'No archived exercises.' : 'No exercises match.'}</div>`}`;
}

export function render(route) {
  if (route.arg === 'exercises') {
    return `<div class="page-head"><a class="back" href="#settings" aria-label="Back">←</a><h1>Exercise library</h1></div>
      <p class="small muted pad">Archived exercises keep their history but are hidden when logging.</p>${library()}`;
  }
  return `<div class="page-head"><h1>Settings</h1></div>
  <h2 class="section-title">Goal & profile</h2>
  ${profileForm()}
  <h2 class="section-title">Apple Health</h2>
  ${healthCard()}
  <h2 class="section-title">Exercises</h2>
  <div class="card card-row"><div class="grow"><h3>Exercise library</h3><div class="small muted">${store.t.exercises.filter((e) => !e.archived).length} exercises · add, rename or archive</div></div>
    <a class="btn" href="#settings/exercises">Manage</a></div>
  <div class="card card-row"><div class="grow"><h3>Templates</h3><div class="small muted">${store.t.templates.length} saved workouts to start from</div></div>
    <a class="btn" href="#templates">Manage</a></div>
  ${exportPanel()}`;
}

export function mount(route) {
  const form = document.querySelector('[data-inline-form=profile]');
  if (form) {
    form.dataset.targetKg = store.profile().target_weight_kg ?? '';
    form.elements.target_weight.addEventListener('input', () => {
      const v = num(form.elements.target_weight.value);
      const unit = form.elements.weight_unit.value;
      form.dataset.targetKg = v == null ? '' : (unit === 'lb' ? v * 0.45359237 : v);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const p = store.profile();
      // The exact stored kg is kept unless the box was typed in (see the input listener below).
      const targetKg = form.dataset.targetKg === '' ? null : Number(form.dataset.targetKg);
      try {
        store.update('profile', p.id, {
          goal: f.goal, weekly_target: f.weekly_target, weight_unit: f.weight_unit, distance_unit: f.distance_unit,
          target_weight_kg: targetKg, minutes_target: f.minutes_target, water_oz: f.water_oz, protein_g: f.protein_g,
          calories_kcal: f.calories_kcal, carbs_g: f.carbs_g, fat_g: f.fat_g, fiber_g: f.fiber_g, sleep_h: f.sleep_h, steps_goal: f.steps_goal, theme: f.theme, show_streak: f.show_streak === 'on',
        });
        applyTheme(f.theme);
        toast('Saved');
        rerender();
      } catch (err) {
        form.querySelector('.form-error').textContent = err.message;
      }
    });
    form.addEventListener('change', (e) => {
      if (e.target.name === 'theme') applyTheme(e.target.value);
      if (e.target.name === 'weight_unit') {
        // Keep the target weight the same real weight when switching units.
        const box = form.elements.target_weight;
        const v = num(box.value);
        if (v != null) box.value = Math.round((e.target.value === 'lb' ? v / 0.45359237 : v * 0.45359237) * 10) / 10;
        form.querySelector('[data-unit-label]').textContent = e.target.value;
      }
    });
  }
  const search = document.querySelector('[data-input=lib-filter]');
  if (search) {
    search.addEventListener('input', () => {
      libFilter = search.value;
      const pos = search.selectionStart;
      rerender();
      const s = document.querySelector('[data-input=lib-filter]');
      s.focus(); s.setSelectionRange(pos, pos);
    });
  }
  if (route.arg !== 'exercises') { libFilter = ''; }
}

function exerciseSheet(ex = null) {
  const e = ex || { name: '', type: 'strength', muscle_group: 'chest' };
  const used = ex && store.t.workout_exercises.some((w) => w.exercise_id === ex.id);
  openSheet(ex ? 'Edit exercise' : 'New exercise', `
    <form class="form" data-form="exercise">
      <label>Name<input name="name" required maxlength="80" value="${esc(e.name)}" autocomplete="off"></label>
      <div class="two">
        <label>Type<select name="type">${['strength', 'cardio'].map((t) => `<option ${t === e.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Muscle group<select name="muscle_group">${MUSCLE_GROUPS.map((m) => `<option ${m === e.muscle_group ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      </div>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">${ex ? 'Save' : 'Add exercise'}</button>
      ${ex ? (ex.archived
        ? `<button type="button" class="btn block" data-action="exercise-unarchive" data-id="${ex.id}">Restore from archive</button>`
        : `<button type="button" class="btn danger block" data-action="exercise-remove" data-id="${ex.id}">${used ? 'Archive (keeps history)' : 'Delete'}</button>`) : ''}
    </form>`, {
    exercise: (f) => {
      if (ex) store.update('exercises', ex.id, f); else store.insert('exercises', f);
      toast(ex ? 'Exercise saved' : 'Exercise added');
      rerender();
      return null;
    },
  });
}

export const actions = {
  'exercise-new': () => exerciseSheet(),
  'exercise-edit': (el) => exerciseSheet(store.get('exercises', el.dataset.id)),
  'exercise-remove': (el) => {
    const r = store.remove('exercises', el.dataset.id);
    closeSheet(); toast(r === 'archived' ? 'Archived: history kept' : 'Exercise deleted'); rerender();
  },
  'exercise-unarchive': (el) => { store.update('exercises', el.dataset.id, { archived: false }); closeSheet(); toast('Restored'); rerender(); },
  'lib-archived': (el) => { showArchived = el.dataset.value === '1'; rerender(); },
  ...dataActions,
  'settings-go': (el) => go(el.dataset.to),
};

// Log workout (F2): fast strength logging with last-session hints, copy last,
// templates, repeat last workout, inline sets, and an autosaved draft.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, fmtDate, fmtShort, $ } from '../ui.js';
import { units } from '../fmt.js';
import { today } from '../dates.js';
import { lastSession, lastStrengthWorkout, workoutDetail, templateDetail, saveStrengthWorkout, saveTemplate, templateFromWorkout } from '../queries.js';
import { render as rerender, go } from '../app.js';

const DRAFT_KEY = 'pulse.draft';
let draft = null;
let focusAfter = null; // selector to focus after the next render

const blankSet = () => ({ weight: '', reps: '', rpe: '' });
const u = () => units(store.profile());

function saveDraft() {
  try { if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage full: draft only kept in memory */ }
}
function loadDraft() {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; }
}
export function clearDraft() {
  draft = null;
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* fine */ }
}
/** Is there an unsaved workout in progress? (shown on Today/Train) */
export function draftInProgress() {
  const d = draft || loadDraft();
  return d && d.exercises?.some((e) => e.sets.some((s) => s.reps || s.weight)) ? d : null;
}

const newDraft = () => ({ id: null, date: today(), name: '', notes: '', overall_rpe: '', duration_min: '', template_id: null, started_at: Date.now(), exercises: [] });

/** Display-unit strings from stored sets. */
function setsToDraft(sets) {
  const un = u();
  return sets.map((s) => ({ weight: s.weight_kg ? String(un.weight(s.weight_kg, 2)) : (s.weight_kg === 0 ? '0' : ''), reps: s.reps ? String(s.reps) : '', rpe: s.rpe != null ? String(s.rpe) : '' }));
}

function draftFromWorkout(id) {
  const w = workoutDetail(store, id);
  if (!w) return null;
  return {
    id: w.id, date: w.date, name: w.name || '', notes: w.notes || '', overall_rpe: w.overall_rpe ?? '', duration_min: w.duration_min ?? '',
    template_id: w.template_id, started_at: null,
    exercises: w.exercises.map((we) => ({ exercise_id: we.exercise_id, sets: setsToDraft(we.sets) })),
  };
}

function draftFromTemplate(id) {
  const tpl = templateDetail(store, id);
  if (!tpl) return null;
  const d = newDraft();
  d.name = tpl.name;
  d.template_id = tpl.id;
  d.exercises = tpl.items.map((it) => {
    const last = lastSession(store, it.exercise_id);
    const n = it.target_sets || last?.sets.length || 3;
    // Prefill from last time if there was one, otherwise target reps with an empty weight.
    const sets = last ? setsToDraft(last.sets).slice(0, n) : [];
    while (sets.length < n) sets.push({ ...(sets.at(-1) || blankSet()), reps: sets.at(-1)?.reps || (it.target_reps ? String(it.target_reps) : ''), rpe: '' });
    return { exercise_id: it.exercise_id, sets: sets.map((s) => ({ ...s, rpe: '' })) };
  });
  return d;
}

function draftFromRepeat(workoutId) {
  const d = draftFromWorkout(workoutId);
  if (!d) return null;
  return { ...newDraft(), name: d.name, template_id: d.template_id, exercises: d.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, rpe: '' })) })) };
}

function hasSets(d) { return d?.exercises.some((e) => e.sets.some((s) => s.reps || s.weight)); }

export function enter(route) {
  const q = route.query;
  if (route.arg) { // edit an existing workout
    const id = Number(route.arg);
    if (draft?.id !== id) { const saved = loadDraft(); draft = saved?.id === id ? saved : draftFromWorkout(id); }
    if (!draft) { toast('That workout no longer exists'); go('#train'); return; }
  } else if (q.get('template') || q.get('repeat')) {
    const current = draft || loadDraft();
    if (hasSets(current) && !current.id && !confirm('Replace the workout in progress?')) { draft = current; }
    else draft = q.get('template') ? draftFromTemplate(Number(q.get('template'))) : draftFromRepeat(Number(q.get('repeat')));
    history.replaceState(null, '', '#log');
    if (!draft) { draft = newDraft(); toast('That template no longer exists'); }
  } else {
    const saved = draft || loadDraft();
    draft = saved && !saved.id ? saved : newDraft();
  }
  saveDraft();
}

function exerciseCard(ex, i) {
  const un = u();
  const e = store.get('exercises', ex.exercise_id);
  const last = lastSession(store, ex.exercise_id, { onOrBefore: draft.date, excludeWorkoutId: draft.id });
  const hint = last
    ? `Last · ${fmtShort(last.date)}: ${last.sets.map((s) => `${s.weight_kg ? un.weight(s.weight_kg) : 'BW'}×${s.reps}`).join(', ')}`
    : 'First time logging this';
  return `<section class="ex-card" aria-label="${esc(e?.name)}">
    <div class="ex-top">
      <div class="grow"><a class="ex-name" href="#exercise/${ex.exercise_id}">${esc(e?.name || 'Unknown exercise')}</a>
        <div class="hint">${esc(hint)}</div></div>
      ${last ? `<button class="btn small" data-action="log-copy-last" data-ex="${i}">Copy last</button>` : ''}
      <button class="icon-btn small" data-action="log-del-ex" data-ex="${i}" aria-label="Remove ${esc(e?.name)}">✕</button>
    </div>
    <div class="set-grid" role="table" aria-label="Sets for ${esc(e?.name)}">
      <div class="set-head" role="row"><span role="columnheader">Set</span><span role="columnheader">${un.w}</span><span role="columnheader">Reps</span><span role="columnheader">RPE</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="set-row" role="row">
        <span class="set-n num" role="cell">${j + 1}</span>
        <input role="cell" aria-label="Set ${j + 1} weight in ${un.w}" type="number" inputmode="decimal" min="0" step="any" placeholder="${last?.sets[j] ? un.weight(last.sets[j].weight_kg) : '0'}" value="${esc(s.weight)}" data-ex="${i}" data-set="${j}" data-log-k="weight">
        <input role="cell" aria-label="Set ${j + 1} reps" type="number" inputmode="numeric" min="1" step="1" placeholder="${last?.sets[j]?.reps ?? ''}" value="${esc(s.reps)}" data-ex="${i}" data-set="${j}" data-log-k="reps">
        <input role="cell" aria-label="Set ${j + 1} RPE, optional" type="number" inputmode="decimal" min="1" max="10" step="0.5" placeholder="–" value="${esc(s.rpe)}" data-ex="${i}" data-set="${j}" data-log-k="rpe">
        <button class="icon-btn tiny" role="cell" data-action="log-del-set" data-ex="${i}" data-set="${j}" aria-label="Delete set ${j + 1}">✕</button>
      </div>`).join('')}
    </div>
    <button class="btn block add-set" data-action="log-add-set" data-ex="${i}">+ Add set</button>
  </section>`;
}

function startOptions() {
  const last = lastStrengthWorkout(store);
  const tpls = store.t.templates;
  return `<div class="start-opts">
    ${last ? `<button class="btn primary block big" data-action="log-repeat" data-id="${last.id}">↻ Repeat last: ${esc(last.name || 'workout')} <span class="sub">${fmtDate(last.date)}</span></button>` : ''}
    ${tpls.length ? `<h2 class="section-title flush">Start from a template</h2><div class="chips plain wrap">${tpls.map((t) => `<button class="chip" data-action="log-template" data-id="${t.id}">${esc(t.name)}</button>`).join('')}</div>` : ''}
    <p class="small muted">Or add exercises one by one below.</p>
  </div>`;
}

export function render() {
  if (!draft) return '<p class="empty">Loading…</p>';
  const editing = Boolean(draft.id);
  const resumed = !editing && draft.date !== today() && hasSets(draft);
  return `<div class="page-head">
      <a class="back" href="#train" aria-label="Back to Train">←</a>
      <h1>${editing ? 'Edit workout' : 'Log workout'}</h1>
      ${editing ? '' : `<button class="btn small ghost" data-action="log-discard" ${hasSets(draft) ? '' : 'hidden'}>Discard</button>`}
    </div>
    ${resumed ? `<div class="notice"><span class="ico" aria-hidden="true">!</span><span>Picked up your unsaved workout from ${fmtDate(draft.date)}.</span></div>` : ''}
    <div class="log-meta">
      <label>Date<input type="date" value="${esc(draft.date)}" max="${today()}" data-log-meta="date" required></label>
      <label class="grow">Name<input value="${esc(draft.name)}" placeholder="e.g. Push day" maxlength="120" data-log-meta="name" autocomplete="off"></label>
    </div>
    ${draft.exercises.length ? '' : startOptions()}
    <div class="ex-list-v2">${draft.exercises.map(exerciseCard).join('')}</div>
    <div class="pad"><button class="btn block ghost big" data-action="log-add-ex">+ Add exercise</button></div>`;
}

export function actionBar() {
  if (!draft) return '';
  const n = draft.exercises.reduce((t, e) => t + e.sets.filter((s) => s.reps).length, 0);
  return `<div class="next"><div class="small muted" id="log-count">${n ? `${n} set${n === 1 ? '' : 's'} ready` : 'Add sets, then finish'}</div>
    <button class="btn primary" data-action="log-finish" ${n ? '' : 'disabled'}>Finish</button></div>`;
}

function updateCount() {
  const n = draft.exercises.reduce((t, e) => t + e.sets.filter((s) => s.reps).length, 0);
  const c = $('#log-count');
  if (c) c.textContent = n ? `${n} set${n === 1 ? '' : 's'} ready` : 'Add sets, then finish';
  const b = $('[data-action=log-finish]');
  if (b) b.disabled = !n;
  const d = $('[data-action=log-discard]');
  if (d) d.hidden = !hasSets(draft);
}

export function init() {
  // One listener for typing in the log screen (inputs carry data-log-* attributes).
  $('#view').addEventListener('input', onInput);
}

export function mount() {
  if (focusAfter) { $(focusAfter)?.focus(); focusAfter = null; }
}

function onInput(e) {
  const el = e.target;
  if (!draft) return;
  if (el.dataset.logMeta) { draft[el.dataset.logMeta] = el.value; saveDraft(); return; }
  if (el.dataset.logK) {
    draft.exercises[+el.dataset.ex].sets[+el.dataset.set][el.dataset.logK] = el.value;
    saveDraft();
    updateCount();
  }
}

// ---- exercise picker ----
function pickerList(q) {
  const recent = new Map();
  for (const we of store.t.workout_exercises) {
    const w = store.get('workouts', we.workout_id);
    if (w && (!recent.get(we.exercise_id) || w.date > recent.get(we.exercise_id))) recent.set(we.exercise_id, w.date);
  }
  const term = q.trim().toLowerCase();
  const inDraft = new Set(draft.exercises.map((e) => e.exercise_id));
  const list = store.t.exercises.filter((e) => !e.archived && e.type === 'strength' && (!term || e.name.toLowerCase().includes(term) || e.muscle_group.includes(term)))
    .sort((a, b) => (recent.get(b.id) || '').localeCompare(recent.get(a.id) || '') || a.name.localeCompare(b.name));
  const exact = store.t.exercises.some((e) => e.name.toLowerCase() === term);
  return `${list.slice(0, 60).map((e) => `<li><button class="item" data-action="log-pick-ex" data-id="${e.id}">
      <span class="grow"><div class="title">${esc(e.name)}</div><div class="sub">${esc(e.muscle_group)}${recent.get(e.id) ? ` · last ${fmtShort(recent.get(e.id))}` : ''}</div></span>
      ${inDraft.has(e.id) ? '<span class="tag">Added</span>' : '<span class="tag">+ Add</span>'}</button></li>`).join('')}
    ${term && !exact ? `<li><button class="item" data-action="log-new-ex" data-name="${esc(q.trim())}"><span class="grow"><div class="title">Create "${esc(q.trim())}"</div><div class="sub">New strength exercise</div></span><span class="tag">+ New</span></button></li>` : ''}
    ${!list.length && !term ? '<li class="empty">No exercises yet.</li>' : ''}`;
}

function openPicker() {
  openSheet('Add exercise', `<input type="search" class="search block-search" placeholder="Search, e.g. squat or chest" aria-label="Search exercises" id="ex-search" autocomplete="off">
    <ul class="list picker" id="ex-results">${pickerList('')}</ul>`);
  const box = $('#ex-search');
  box.addEventListener('input', () => { $('#ex-results').innerHTML = pickerList(box.value); });
  setTimeout(() => box.focus(), 50);
}

function addExercise(id) {
  draft.exercises.push({ exercise_id: id, sets: [blankSet()] });
  saveDraft();
  closeSheet();
  focusAfter = `[data-ex="${draft.exercises.length - 1}"][data-set="0"][data-log-k="weight"]`;
  rerender();
}

// ---- finish ----
function finishSheet() {
  const mins = draft.duration_min !== '' && draft.duration_min != null ? draft.duration_min
    : draft.started_at ? Math.max(1, Math.round((Date.now() - draft.started_at) / 60000)) : '';
  openSheet(draft.id ? 'Save changes' : 'Finish workout', `
    <form class="form" data-form="finish">
      <div class="two">
        <label>Duration (min)<input type="number" name="duration_min" min="1" max="1440" inputmode="numeric" value="${esc(mins > 300 ? '' : mins)}" placeholder="optional"></label>
        <label>Overall effort (RPE)<input type="number" name="overall_rpe" min="1" max="10" step="0.5" inputmode="decimal" value="${esc(draft.overall_rpe)}" placeholder="1–10, optional"></label>
      </div>
      <label>How did it feel?<textarea name="notes" placeholder="Optional notes">${esc(draft.notes)}</textarea></label>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block big">${draft.id ? 'Save changes' : 'Save workout'}</button>
      ${draft.id ? `<button type="button" class="btn block" data-action="log-save-template" data-id="${draft.id}">Save as template</button>
      <button type="button" class="btn danger block" data-action="log-delete" data-id="${draft.id}">Delete workout</button>` : ''}
    </form>`, {
    finish: (f) => {
      Object.assign(draft, { duration_min: f.duration_min, overall_rpe: f.overall_rpe, notes: f.notes });
      const editing = Boolean(draft.id);
      const { prs } = saveStrengthWorkout(store, draft, u().toKg);
      clearDraft();
      const un = u();
      toast(prs.length ? `🏆 New PR: ${prs[0].exercise} ${un.weight(prs[0].weight_kg)} ${un.w} × ${prs[0].reps}` : editing ? 'Workout updated' : 'Workout saved 💪');
      go(editing ? '#history' : '#today');
      return null;
    },
  });
}

export const actions = {
  'log-add-ex': openPicker,
  'log-pick-ex': (el) => addExercise(Number(el.dataset.id)),
  'log-new-ex': (el) => {
    const e = store.insert('exercises', { name: el.dataset.name, type: 'strength', muscle_group: 'full body' });
    toast(`Added "${e.name}" to your library`);
    addExercise(e.id);
  },
  'log-copy-last': (el) => {
    const i = Number(el.dataset.ex);
    const last = lastSession(store, draft.exercises[i].exercise_id, { onOrBefore: draft.date, excludeWorkoutId: draft.id });
    if (!last) return;
    draft.exercises[i].sets = setsToDraft(last.sets).map((s) => ({ ...s, rpe: '' }));
    saveDraft();
    rerender();
  },
  'log-add-set': (el) => {
    const i = Number(el.dataset.ex);
    const sets = draft.exercises[i].sets;
    const prev = sets.at(-1);
    sets.push(prev ? { weight: prev.weight, reps: prev.reps, rpe: '' } : blankSet());
    saveDraft();
    focusAfter = `[data-ex="${i}"][data-set="${sets.length - 1}"][data-log-k="reps"]`;
    rerender();
  },
  'log-del-set': (el) => {
    const ex = draft.exercises[Number(el.dataset.ex)];
    ex.sets.splice(Number(el.dataset.set), 1);
    if (!ex.sets.length) ex.sets.push(blankSet());
    saveDraft();
    rerender();
  },
  'log-del-ex': (el) => {
    const i = Number(el.dataset.ex);
    const ex = draft.exercises[i];
    if (ex.sets.some((s) => s.reps || s.weight) && !confirm('Remove this exercise and its sets?')) return;
    draft.exercises.splice(i, 1);
    saveDraft();
    rerender();
  },
  'log-repeat': (el) => { draft = draftFromRepeat(Number(el.dataset.id)); saveDraft(); rerender(); },
  'log-template': (el) => { draft = draftFromTemplate(Number(el.dataset.id)); saveDraft(); rerender(); },
  'log-finish': finishSheet,
  'log-discard': () => {
    if (!confirm('Discard this workout? Nothing will be saved.')) return;
    clearDraft();
    go('#train');
  },
  'log-save-template': (el) => {
    const fromW = templateFromWorkout(store, Number(el.dataset.id));
    const name = prompt('Template name', fromW.name);
    if (name == null) return;
    const tpl = saveTemplate(store, { ...fromW, name });
    closeSheet();
    toast(`Saved template "${tpl.name}"`);
  },
  'log-delete': (el) => {
    if (!confirm('Delete this workout? This cannot be undone.')) return;
    store.remove('workouts', Number(el.dataset.id));
    clearDraft();
    closeSheet();
    toast('Workout deleted');
    go('#history');
  },
};

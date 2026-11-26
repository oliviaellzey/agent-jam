// Templates (F10): list, create, edit (exercises with target sets × reps, reorder),
// delete, and start a session from one.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, $ } from '../ui.js';
import { templateDetail, saveTemplate } from '../queries.js';
import { render as rerender, go } from '../app.js';

let draft = null; // { id, name, notes, items: [{ exercise_id, target_sets, target_reps }] }

export function enter(route) {
  if (!route.arg) { draft = null; return; }
  if (route.arg === 'new') { if (!draft || draft.id) draft = { id: null, name: '', notes: '', items: [] }; return; }
  const id = Number(route.arg);
  if (draft?.id === id) return;
  const t = templateDetail(store, id);
  draft = t ? { id: t.id, name: t.name, notes: t.notes || '', items: t.items.map((i) => ({ exercise_id: i.exercise_id, target_sets: i.target_sets ?? '', target_reps: i.target_reps ?? '' })) } : null;
}

function listPage() {
  const tpls = store.t.templates.map((t) => templateDetail(store, t.id)).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="page-head"><a class="back" href="#train" aria-label="Back to Train">←</a><h1>Templates</h1><a class="btn small primary" href="#templates/new">+ New</a></div>
  <p class="small muted pad">Saved workouts to start from. Tip: save any logged workout as a template from its edit screen.</p>
  ${tpls.length ? `<div class="wcards">${tpls.map((t) => `<div class="wcard">
    <div class="grow"><h3>${esc(t.name)}</h3><div class="meta">${t.items.map((i) => esc(i.exercise.name)).join(' · ') || 'No exercises'}</div>${t.notes ? `<div class="meta">${esc(t.notes)}</div>` : ''}</div>
    <div class="col-btns"><a class="btn primary small" href="#log?template=${t.id}" aria-label="Start ${esc(t.name)}">Start</a><a class="btn small" href="#templates/${t.id}" aria-label="Edit ${esc(t.name)}">Edit</a></div>
  </div>`).join('')}</div>` : '<div class="empty">No templates yet. Tap <b>+ New</b> to create one.</div>'}`;
}

function editorPage() {
  if (!draft) return '<div class="page-head"><a class="back" href="#templates" aria-label="Back">←</a><h1>Not found</h1></div><div class="empty">That template no longer exists.</div>';
  return `<div class="page-head"><a class="back" href="#templates" aria-label="Back to templates">←</a><h1>${draft.id ? 'Edit template' : 'New template'}</h1></div>
  <div class="card form">
    <label>Name<input data-tpl="name" value="${esc(draft.name)}" maxlength="120" placeholder="e.g. Push day" autocomplete="off"></label>
    <label>Notes (optional)<input data-tpl="notes" value="${esc(draft.notes)}" maxlength="300"></label>
  </div>
  <h2 class="section-title">Exercises <small>target sets × reps</small></h2>
  ${draft.items.length ? `<ul class="list tpl-items">${draft.items.map((it, i) => {
    const e = store.get('exercises', it.exercise_id);
    return `<li><span class="grow"><div class="title">${esc(e?.name || 'Missing exercise')}</div>
      <div class="tpl-targets"><input type="number" min="1" max="20" inputmode="numeric" aria-label="${esc(e?.name)} target sets" value="${esc(it.target_sets)}" data-tpl-i="${i}" data-tpl-k="target_sets"><span>×</span><input type="number" min="1" max="100" inputmode="numeric" aria-label="${esc(e?.name)} target reps" value="${esc(it.target_reps)}" data-tpl-i="${i}" data-tpl-k="target_reps"></div></span>
      <button class="icon-btn small" data-action="tpl-move" data-i="${i}" data-dir="-1" aria-label="Move ${esc(e?.name)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="icon-btn small" data-action="tpl-move" data-i="${i}" data-dir="1" aria-label="Move ${esc(e?.name)} down" ${i === draft.items.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="icon-btn small" data-action="tpl-remove" data-i="${i}" aria-label="Remove ${esc(e?.name)}">✕</button></li>`;
  }).join('')}</ul>` : '<div class="empty">No exercises yet.</div>'}
  <div class="pad" style="margin-top:12px"><button class="btn block ghost" data-action="tpl-add">+ Add exercise</button></div>
  <div class="cta"><div class="form-error" role="alert" id="tpl-error"></div>
    <button class="btn primary block big" data-action="tpl-save">Save template</button>
    ${draft.id ? `<button class="btn danger block" data-action="tpl-delete" style="margin-top:8px">Delete template</button>` : ''}</div>`;
}

export function render(route) { return route.arg ? editorPage() : listPage(); }

export function init() {
  $('#view').addEventListener('input', (e) => {
    if (!draft) return;
    const el = e.target;
    if (el.dataset.tpl) draft[el.dataset.tpl] = el.value;
    if (el.dataset.tplK) draft.items[Number(el.dataset.tplI)][el.dataset.tplK] = el.value;
  });
}

function picker() {
  const list = (q) => {
    const term = q.trim().toLowerCase();
    return store.t.exercises.filter((e) => !e.archived && e.type === 'strength' && (!term || e.name.toLowerCase().includes(term) || e.muscle_group.includes(term)))
      .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60)
      .map((e) => `<li><button class="item" data-action="tpl-pick" data-id="${e.id}"><span class="grow"><div class="title">${esc(e.name)}</div><div class="sub">${esc(e.muscle_group)}</div></span><span class="tag">+ Add</span></button></li>`).join('') || '<li class="empty">No match. Add new exercises in Settings → Exercise library.</li>';
  };
  openSheet('Add exercise', `<input type="search" class="search block-search" id="tpl-search" placeholder="Search exercises" aria-label="Search exercises" autocomplete="off"><ul class="list picker" id="tpl-results">${list('')}</ul>`);
  const box = $('#tpl-search');
  box.addEventListener('input', () => { $('#tpl-results').innerHTML = list(box.value); });
}

export const actions = {
  'tpl-add': picker,
  'tpl-pick': (el) => { draft.items.push({ exercise_id: Number(el.dataset.id), target_sets: 3, target_reps: 8 }); closeSheet(); rerender(); },
  'tpl-move': (el) => {
    const i = Number(el.dataset.i); const j = i + Number(el.dataset.dir);
    if (j < 0 || j >= draft.items.length) return;
    [draft.items[i], draft.items[j]] = [draft.items[j], draft.items[i]];
    rerender();
  },
  'tpl-remove': (el) => { draft.items.splice(Number(el.dataset.i), 1); rerender(); },
  'tpl-save': () => {
    try {
      const tpl = saveTemplate(store, { id: draft.id, name: draft.name, notes: draft.notes, items: draft.items.map((i) => ({ exercise_id: i.exercise_id, target_sets: Number(i.target_sets) || null, target_reps: Number(i.target_reps) || null })) });
      draft = null;
      toast(`Saved "${tpl.name}"`);
      go('#templates');
    } catch (e) { $('#tpl-error').textContent = e.message; }
  },
  'tpl-delete': () => {
    if (!confirm('Delete this template? Workouts you logged from it are kept.')) return;
    store.remove('templates', draft.id);
    draft = null;
    toast('Template deleted');
    go('#templates');
  },
};

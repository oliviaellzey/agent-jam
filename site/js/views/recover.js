// Recover tab: sleep & recovery log (F7), weight and measurements (F6).
// Each section has a quick-add form and a trend chart with a 4 / 12 / 52 week toggle.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, num, fmtDate, fmtShort, round1 } from '../ui.js';
import { units } from '../fmt.js';
import { today, addDays } from '../dates.js';
import { movingAverage } from '../calc.js';
import { lineChart, COLORS } from '../charts.js';
import { render as rerender } from '../app.js';

const RANGES = [[4, '4w'], [12, '12w'], [52, '1y']];
const range = { weight: 12, measure: 12, sleep: 4 };
export const MEASURES = [['waist_cm', 'Waist'], ['hips', 'Hips'], ['chest', 'Chest'], ['arm', 'Arm'], ['thigh', 'Thigh']];
let measureKey = 'waist_cm';

/** Sub-sections other milestones add (sleep & recovery arrives in milestone 12). */
export const SECTIONS = {};
const tabs = () => [...Object.entries(SECTIONS).map(([k, s]) => [k, s.title]), ['weight', 'Weight'], ['measure', 'Measurements']];
const sub = (route) => (tabs().some(([k]) => k === route.arg) ? route.arg : (SECTIONS.sleep ? 'sleep' : 'weight'));

const measureCm = (row, key) => (key === 'waist_cm' ? row.waist_cm : row.other_json?.[key] ?? null);

function rangeToggle(key) {
  return `<div class="segmented range" role="group" aria-label="Time range">${RANGES.map(([w, l]) => `<button class="chip" data-action="recover-range" data-key="${key}" data-weeks="${w}" aria-pressed="${range[key] === w}">${l}</button>`).join('')}</div>`;
}

function weightSection() {
  const un = units(store.profile());
  const p = store.profile();
  const rows = store.t.body_metrics.filter((b) => b.weight_kg != null).sort((a, b) => a.date.localeCompare(b.date));
  const ma = movingAverage(rows.map((b) => ({ date: b.date, value: b.weight_kg })));
  const latest = ma.at(-1);
  const weekAgo = ma.filter((x) => x.date <= addDays(today(), -7)).at(-1);
  const diff = latest && weekAgo ? latest.avg - weekAgo.avg : null;
  return `
  <div class="card">
    <form class="quick-add" data-inline-form="weight">
      <label>Date<input type="date" name="date" value="${today()}" max="${today()}" required></label>
      <label>Weight (${un.w})<input type="number" name="weight" min="1" step="0.1" inputmode="decimal" required placeholder="${latest ? un.weight(latest.value) : ''}"></label>
      <button class="btn primary">Add</button>
    </form>
    <div class="form-error" role="alert"></div>
  </div>
  <div class="card">
    <div class="row-between"><div class="grow">
      <div class="k-label">7-day average</div>
      <div class="big-num">${latest ? `${un.weight(latest.avg)} <small>${un.w}</small>` : '—'}</div>
      <div class="small muted">${diff != null ? `${diff > 0 ? '▲' : diff < 0 ? '▼' : '='} ${Math.abs(un.weight(diff))} ${un.w} vs a week ago` : 'Log a few weigh-ins to see your trend'}${p.target_weight_kg ? ` · target ${un.weightStr(p.target_weight_kg)}` : ''}</div>
    </div>${rangeToggle('weight')}</div>
    <div class="chart" id="chart-weight"></div>
  </div>
  ${entryList(rows.slice().reverse().slice(0, 10), (b) => `${un.weightStr(b.weight_kg)}`, 'weight')}`;
}

function measureSection() {
  const un = units(store.profile());
  const rows = store.t.body_metrics.filter((b) => MEASURES.some(([k]) => measureCm(b, k) != null)).sort((a, b) => a.date.localeCompare(b.date));
  return `
  <div class="card">
    <form class="form" data-inline-form="measure">
      <label>Date<input type="date" name="date" value="${today()}" max="${today()}" required></label>
      <div class="measure-grid">${MEASURES.map(([k, l]) => `<label>${l} (${un.l})<input type="number" name="${k}" min="1" step="0.1" inputmode="decimal"></label>`).join('')}</div>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">Save measurements</button>
    </form>
  </div>
  <div class="card">
    <div class="chips plain wrap" role="group" aria-label="Measurement">${MEASURES.map(([k, l]) => `<button class="chip" data-action="measure-key" data-key="${k}" aria-pressed="${measureKey === k}">${l}</button>`).join('')}</div>
    <div class="row-between" style="margin-top:8px"><div class="grow k-label">${MEASURES.find(([k]) => k === measureKey)[1]} (${un.l})</div>${rangeToggle('measure')}</div>
    <div class="chart" id="chart-measure"></div>
  </div>
  ${entryList(rows.slice().reverse().slice(0, 10), (b) => MEASURES.filter(([k]) => measureCm(b, k) != null).map(([k, l]) => `${l} ${un.len(measureCm(b, k))} ${un.l}`).join(' · '), 'measure')}`;
}

function entryList(rows, fmt, kind) {
  if (!rows.length) return `<div class="empty">${kind === 'weight' ? 'No weigh-ins yet. Add today\'s weight above.' : 'No measurements yet. Add some above. Every field is optional.'}</div>`;
  return `<h2 class="section-title">Recent entries</h2><ul class="list">${rows.map((b) => `<li><button class="item" data-action="body-edit" data-id="${b.id}">
    <span class="grow"><div class="title">${esc(fmt(b))}</div><div class="sub">${fmtDate(b.date)}</div></span><span class="tag">Edit</span></button></li>`).join('')}</ul>`;
}

export function render(route) {
  const s = sub(route);
  const body = s === 'weight' ? weightSection() : s === 'measure' ? measureSection() : SECTIONS[s].render();
  return `<div class="chips subtabs" role="tablist" aria-label="Recover sections">${tabs().map(([k, l]) => `<a class="chip" role="tab" href="#recover/${k}" aria-selected="${k === s}" aria-pressed="${k === s}">${l}</a>`).join('')}</div>${body}`;
}

export function mount(route) {
  const s = sub(route);
  const un = units(store.profile());
  const from = (weeks) => addDays(today(), -7 * weeks + 1);
  if (s === 'weight') {
    const rows = store.t.body_metrics.filter((b) => b.weight_kg != null);
    const ma = movingAverage(rows.map((b) => ({ date: b.date, value: b.weight_kg }))).filter((p) => p.date >= from(range.weight));
    const p = store.profile();
    lineChart(document.getElementById('chart-weight'), {
      label: `Body weight, last ${range.weight} weeks`, unit: un.w, from: from(range.weight), to: today(),
      series: [
        { name: 'Weigh-ins', kind: 'dots', color: COLORS.weightRaw, points: ma.map((x) => ({ x: x.date, y: un.weight(x.value) })) },
        { name: '7-day average', short: '7-day avg', markers: false, label: false, color: COLORS.weight, points: ma.map((x) => ({ x: x.date, y: un.weight(x.avg) })) },
      ],
      target: p.target_weight_kg ? { y: un.weight(p.target_weight_kg), label: `Target ${un.weight(p.target_weight_kg)}` } : null,
      empty: 'Add a weigh-in to start your trend.',
    });
    inlineForm('weight', (f) => {
      const w = num(f.weight);
      if (w == null) throw new Error('Enter your weight');
      store.upsertByDate('body_metrics', f.date, { weight_kg: un.toKg(w) });
      toast('Weight saved');
    });
  }
  if (s === 'measure') {
    const pts = store.t.body_metrics.map((b) => ({ x: b.date, y: measureCm(b, measureKey) })).filter((p) => p.y != null && p.x >= from(range.measure));
    lineChart(document.getElementById('chart-measure'), {
      label: `${measureKey} over time`, unit: un.l, from: from(range.measure), to: today(),
      series: [{ name: MEASURES.find(([k]) => k === measureKey)[1], color: COLORS.waist, points: pts.map((p) => ({ x: p.x, y: un.len(p.y) })) }],
      empty: 'No entries in this range yet.',
    });
    inlineForm('measure', (f) => {
      const vals = Object.fromEntries(MEASURES.map(([k]) => [k, un.toCm(num(f[k]))]));
      if (MEASURES.every(([k]) => vals[k] == null)) throw new Error('Enter at least one measurement');
      const existing = store.t.body_metrics.find((b) => b.date === f.date);
      const other = { ...(existing?.other_json || {}) };
      for (const [k] of MEASURES.slice(1)) if (vals[k] != null) other[k] = round1(vals[k]);
      store.upsertByDate('body_metrics', f.date, { ...(vals.waist_cm != null ? { waist_cm: vals.waist_cm } : {}), other_json: Object.keys(other).length ? other : null });
      toast('Measurements saved');
    });
  }
  SECTIONS[s]?.mount?.();
}

/** Wire a form on the page: run fn(fields), show errors inline, re-render on success. */
export function inlineForm(name, fn) {
  const form = document.querySelector(`[data-inline-form=${name}]`);
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const err = form.parentElement.querySelector('.form-error');
    try { fn(Object.fromEntries(new FormData(form))); rerender(); } catch (ex) { if (err) err.textContent = ex.message; }
  });
}

function bodyEditSheet(id) {
  const b = store.get('body_metrics', id);
  const un = units(store.profile());
  openSheet(`Edit ${fmtShort(b.date)}`, `<form class="form" data-form="body-edit">
    <label>Weight (${un.w})<input type="number" name="weight" min="1" step="0.1" inputmode="decimal" value="${b.weight_kg != null ? un.weight(b.weight_kg) : ''}"></label>
    <div class="measure-grid">${MEASURES.map(([k, l]) => `<label>${l} (${un.l})<input type="number" name="${k}" min="1" step="0.1" inputmode="decimal" value="${measureCm(b, k) != null ? un.len(measureCm(b, k)) : ''}"></label>`).join('')}</div>
    <div class="form-error" role="alert"></div>
    <button class="btn primary block">Save</button>
    <button type="button" class="btn danger block" data-action="body-delete" data-id="${b.id}">Delete this day's entry</button>
  </form>`, {
    'body-edit': (f) => {
      const other = {};
      for (const [k] of MEASURES.slice(1)) { const v = un.toCm(num(f[k])); if (v != null) other[k] = round1(v); }
      store.update('body_metrics', b.id, { weight_kg: un.toKg(num(f.weight)), waist_cm: un.toCm(num(f.waist_cm)), other_json: Object.keys(other).length ? other : null });
      toast('Saved'); rerender(); return null;
    },
  });
}

export const actions = {
  'recover-range': (el) => { range[el.dataset.key] = Number(el.dataset.weeks); rerender(); },
  'measure-key': (el) => { measureKey = el.dataset.key; rerender(); },
  'body-edit': (el) => bodyEditSheet(Number(el.dataset.id)),
  'body-delete': (el) => { if (!confirm('Delete this entry?')) return; store.remove('body_metrics', Number(el.dataset.id)); closeSheet(); toast('Deleted'); rerender(); },
};

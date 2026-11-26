// Recover tab: sleep & recovery log (F7) and weight (F6).
// Each section has a quick-add form and a trend chart with a 4 / 12 / 52 week toggle.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, num, fmtDate, fmtShort } from '../ui.js';
import { units } from '../fmt.js';
import { today, addDays } from '../dates.js';
import { movingAverage } from '../calc.js';
import { lineChart, COLORS } from '../charts.js';
import { render as rerender } from '../app.js';

const RANGES = [[4, '4w'], [12, '12w'], [52, '1y']];
const range = { weight: 12, sleep: 4 };

/** Sub-sections other milestones add (sleep & recovery arrives in milestone 12). */
export const SECTIONS = {};
const tabs = () => [...Object.entries(SECTIONS).map(([k, s]) => [k, s.title]), ['weight', 'Weight']];
const sub = (route) => (tabs().some(([k]) => k === route.arg) ? route.arg : (SECTIONS.sleep ? 'sleep' : 'weight'));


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

function entryList(rows, fmt, kind) {
  if (!rows.length) return '<div class="empty">No weigh-ins yet. Add today\'s weight above.</div>';
  return `<h2 class="section-title">Recent entries</h2><ul class="list">${rows.map((b) => `<li><button class="item" data-action="body-edit" data-id="${b.id}">
    <span class="grow"><div class="title">${esc(fmt(b))}</div><div class="sub">${fmtDate(b.date)}</div></span><span class="tag">Edit</span></button></li>`).join('')}</ul>`;
}

export function render(route) {
  const s = sub(route);
  const body = s === 'weight' ? weightSection() : SECTIONS[s].render();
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
    <label>Weight (${un.w})<input type="number" name="weight" min="1" step="0.1" inputmode="decimal" required value="${b.weight_kg != null ? un.weight(b.weight_kg) : ''}"></label>
    <div class="form-error" role="alert"></div>
    <button class="btn primary block">Save</button>
    <button type="button" class="btn danger block" data-action="body-delete" data-id="${b.id}">Delete this weigh-in</button>
  </form>`, {
    'body-edit': (f) => {
      store.update('body_metrics', b.id, { weight_kg: un.toKg(num(f.weight)) });
      toast('Saved'); rerender(); return null;
    },
  });
}

export const actions = {
  'recover-range': (el) => { range[el.dataset.key] = Number(el.dataset.weeks); rerender(); },
  'body-edit': (el) => bodyEditSheet(Number(el.dataset.id)),
  'body-delete': (el) => { if (!confirm('Delete this entry?')) return; store.remove('body_metrics', Number(el.dataset.id)); closeSheet(); toast('Deleted'); rerender(); },
};

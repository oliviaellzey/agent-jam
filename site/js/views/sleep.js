// Sleep & recovery log (F7): sleep hours, optional resting HR and HRV, and a 1–5
// "how I feel" score per day, with trend charts. Raw values only (no readiness score).
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast, num, fmtDate, fmtH } from '../ui.js';
import { today, addDays } from '../dates.js';
import { mean } from '../calc.js';
import { lineChart, COLORS } from '../charts.js';
import { SECTIONS, inlineForm } from './recover.js';
import { card as healthCard } from './health-sync.js';
import { render as rerender } from '../app.js';

let weeks = 0; // 0 = 30 days
const FEEL = ['', 'Awful', 'Low', 'OK', 'Good', 'Great'];

function feelPicker(value, name = 'feel_score') {
  return `<div class="segmented feel" role="radiogroup" aria-label="How do you feel">${[1, 2, 3, 4, 5].map((n) => `<label class="seg"><input type="radio" name="${name}" value="${n}" ${value === n ? 'checked' : ''}><span>${n}<small>${FEEL[n]}</small></span></label>`).join('')}</div>`;
}

const hm = (h) => (h == null ? ['', ''] : [Math.floor(h), Math.round((h % 1) * 60)]);
function sleepHours(f) {
  if (f.h === '' && f.m === '') return null;
  return Math.round(((num(f.h) || 0) + (num(f.m) || 0) / 60) * 100) / 100;
}

function render() {
  const t = today();
  const p = store.profile();
  const cur = store.t.recovery_logs.find((r) => r.date === t) || {};
  const [h, m] = hm(cur.sleep_hours);
  const days = weeks ? weeks * 7 : 30;
  const from = addDays(t, -days + 1);
  const rows = store.t.recovery_logs.filter((r) => r.date >= from);
  const avg = (k) => mean(rows.map((r) => r[k]));
  const recent = [...store.t.recovery_logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  return `
  ${healthCard()}
  <div class="card">
    <form class="form" data-inline-form="recovery">
      <div class="two">
        <label>Date<input type="date" name="date" value="${t}" max="${t}" required></label>
        <div class="field">Sleep<div class="hm"><input type="number" name="h" min="0" max="24" inputmode="numeric" placeholder="h" value="${h}" aria-label="Sleep hours"><span>h</span><input type="number" name="m" min="0" max="59" step="5" inputmode="numeric" placeholder="min" value="${m}" aria-label="Sleep minutes"><span>m</span></div></div>
      </div>
      <div class="field">How do you feel? (optional)${feelPicker(cur.feel_score)}</div>
      <details class="more"${cur.resting_hr || cur.hrv_ms || cur.steps ? ' open' : ''}><summary>Steps, resting heart rate & HRV (optional)</summary>
        <label>Steps<input type="number" name="steps" min="0" max="200000" inputmode="numeric" value="${esc(cur.steps ?? '')}"></label>
        <div class="two">
          <label>Resting HR (bpm)<input type="number" name="resting_hr" min="25" max="200" inputmode="numeric" value="${esc(cur.resting_hr ?? '')}"></label>
          <label>HRV (ms)<input type="number" name="hrv_ms" min="1" max="300" step="0.1" inputmode="decimal" value="${esc(cur.hrv_ms ?? '')}"></label>
        </div>
      </details>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">Save</button>
    </form>
  </div>
  <div class="row-between pad" style="margin-top:8px"><div class="grow k-label">Trends · ${weeks ? `${weeks} weeks` : '30 days'}</div>
    <div class="segmented range" role="group" aria-label="Time range">${[[0, '30d'], [12, '12w'], [52, '1y']].map(([w, l]) => `<button class="chip" data-action="sleep-range" data-weeks="${w}" aria-pressed="${weeks === w}">${l}</button>`).join('')}</div></div>
  <div class="card"><div class="row-between"><div class="grow"><div class="k-label">Sleep</div><div class="big-num">${avg('sleep_hours') != null ? fmtH(avg('sleep_hours')) : '—'} <small>avg</small></div></div><span class="small muted">goal ${fmtH(p.sleep_h)}</span></div><div class="chart" id="chart-sleep"></div></div>
  <div class="card"><div class="k-label">How you feel</div><div class="big-num">${avg('feel_score') != null ? Math.round(avg('feel_score') * 10) / 10 : '—'} <small>avg of 5</small></div><div class="chart" id="chart-feel"></div></div>
  <div class="card"><div class="k-label">Resting heart rate</div><div class="big-num">${avg('resting_hr') != null ? Math.round(avg('resting_hr')) : '—'} <small>bpm avg</small></div><div class="chart" id="chart-rhr"></div></div>
  <div class="card"><div class="k-label">HRV</div><div class="big-num">${avg('hrv_ms') != null ? Math.round(avg('hrv_ms')) : '—'} <small>ms avg</small></div><div class="chart" id="chart-hrv"></div></div>
  <div class="card"><div class="row-between"><div class="grow"><div class="k-label">Steps</div><div class="big-num">${avg('steps') != null ? Math.round(avg('steps')).toLocaleString() : '—'} <small>a day avg</small></div></div><span class="small muted">goal ${p.steps_goal.toLocaleString()}</span></div><div class="chart" id="chart-steps"></div></div>
  <p class="small muted pad">Shown as your own numbers and trends: Pulse doesn't turn them into a score or give medical advice.</p>
  ${recent.length ? `<h2 class="section-title">Recent entries</h2><ul class="list">${recent.map((r) => `<li><button class="item" data-action="recovery-edit" data-id="${r.id}">
    <span class="grow"><div class="title">${fmtDate(r.date)}</div><div class="sub">${[r.sleep_hours != null ? `Sleep ${fmtH(r.sleep_hours)}` : null, r.feel_score ? `Feel ${r.feel_score}/5` : null, r.resting_hr ? `RHR ${r.resting_hr}` : null, r.hrv_ms ? `HRV ${r.hrv_ms} ms` : null, r.steps != null ? `${r.steps.toLocaleString()} steps` : null].filter(Boolean).join(' · ') || '—'}</div></span><span class="tag">Edit</span></button></li>`).join('')}</ul>`
    : '<div class="empty">No entries yet. Log last night\'s sleep above. Everything else is optional.</div>'}`;
}

function mount() {
  const t = today();
  const days = weeks ? weeks * 7 : 30;
  const from = addDays(t, -days + 1);
  const rows = store.t.recovery_logs.filter((r) => r.date >= from);
  const pts = (k) => rows.filter((r) => r[k] != null).map((r) => ({ x: r.date, y: r[k] }));
  const p = store.profile();
  const common = { from, to: t, height: 160 };
  lineChart(document.getElementById('chart-sleep'), { ...common, label: 'Sleep hours', unit: 'h', fmtY: fmtH, target: { y: p.sleep_h, label: `Goal ${fmtH(p.sleep_h)}` }, series: [{ name: 'Sleep', color: COLORS.sleep, points: pts('sleep_hours') }], empty: 'No sleep logged in this range.' });
  lineChart(document.getElementById('chart-feel'), { ...common, label: 'How you feel, 1 to 5', unit: '1–5', fmtY: (y) => `${y} (${FEEL[Math.round(y)]})`, series: [{ name: 'Feel', color: COLORS.feel, points: pts('feel_score') }], empty: 'No feel scores in this range.' });
  lineChart(document.getElementById('chart-rhr'), { ...common, label: 'Resting heart rate', unit: 'bpm', series: [{ name: 'Resting HR', color: COLORS.rhr, points: pts('resting_hr') }], empty: 'Optional: add resting heart rate to see a trend.' });
  lineChart(document.getElementById('chart-steps'), { ...common, label: 'Steps per day', unit: 'steps', zero: true, fmtY: (y) => `${Math.round(y).toLocaleString()} steps`, target: { y: p.steps_goal, label: `Goal ${p.steps_goal.toLocaleString()}` }, series: [{ name: 'Steps', color: COLORS.volume, points: pts('steps') }], empty: 'Sync steps from your iPhone (Apple Health box above) or add them in the form.' });
  lineChart(document.getElementById('chart-hrv'), { ...common, label: 'Heart rate variability', unit: 'ms', series: [{ name: 'HRV', color: COLORS.hrv, points: pts('hrv_ms') }], empty: 'Optional: add HRV to see a trend.' });
  inlineForm('recovery', (f) => {
    const fields = { sleep_hours: sleepHours(f), resting_hr: num(f.resting_hr), hrv_ms: num(f.hrv_ms), feel_score: num(f.feel_score), steps: num(f.steps) };
    if (Object.values(fields).every((v) => v == null)) throw new Error('Enter at least your sleep, how you feel, or another number');
    store.upsertByDate('recovery_logs', f.date, fields);
    toast('Saved');
  });
}

function editSheet(id) {
  const r = store.get('recovery_logs', id);
  const [h, m] = hm(r.sleep_hours);
  openSheet(`Edit ${fmtDate(r.date)}`, `<form class="form" data-form="recovery-edit">
    <div class="field">Sleep<div class="hm"><input type="number" name="h" min="0" max="24" inputmode="numeric" value="${h}" aria-label="Sleep hours"><span>h</span><input type="number" name="m" min="0" max="59" inputmode="numeric" value="${m}" aria-label="Sleep minutes"><span>m</span></div></div>
    <div class="field">How you felt${feelPicker(r.feel_score)}</div>
    <div class="two">
      <label>Resting HR (bpm)<input type="number" name="resting_hr" min="25" max="200" inputmode="numeric" value="${esc(r.resting_hr ?? '')}"></label>
      <label>HRV (ms)<input type="number" name="hrv_ms" min="1" max="300" step="0.1" inputmode="decimal" value="${esc(r.hrv_ms ?? '')}"></label>
    </div>
    <label>Steps<input type="number" name="steps" min="0" max="200000" inputmode="numeric" value="${esc(r.steps ?? '')}"></label>
    <div class="form-error" role="alert"></div>
    <button class="btn primary block">Save</button>
    <button type="button" class="btn danger block" data-action="recovery-delete" data-id="${r.id}">Delete this day</button>
  </form>`, {
    'recovery-edit': (f) => {
      store.update('recovery_logs', r.id, { sleep_hours: sleepHours(f), resting_hr: num(f.resting_hr), hrv_ms: num(f.hrv_ms), feel_score: num(f.feel_score), steps: num(f.steps) });
      toast('Saved'); rerender(); return null;
    },
  });
}

SECTIONS.sleep = { title: 'Sleep & recovery', render, mount };

export const actions = {
  'sleep-range': (el) => { weeks = Number(el.dataset.weeks); rerender(); },
  'recovery-edit': (el) => editSheet(Number(el.dataset.id)),
  'recovery-delete': (el) => { if (!confirm('Delete this entry?')) return; store.remove('recovery_logs', Number(el.dataset.id)); closeSheet(); toast('Deleted'); rerender(); },
};

import {
  today, addDays, weekStart, weekday, weekSummary, weekStreak, recentWeeks, recovery, RECOVERY_TEXT,
  suggestPreset, mergeStrava, normalise, emptyState, uid, waterOn, proteinOn, kcalOn, POINTS, WIN_SHARE,
  parseHealthText, mergeHealth,
} from './logic.js';
import { PRESETS, TYPES } from './presets.js';

// ---------------------------------------------------------------- storage
const KEY = 'pulse.v1';
function load() {
  try { return normalise(JSON.parse(localStorage.getItem(KEY))); } catch { return emptyState(); }
}
let S = load();
let storageOk = true;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; }
}

// ---------------------------------------------------------------- helpers
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtDate = (d, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, opts);
const fmtL = (ml) => `${Math.round(ml / 100) / 10}`;
const fmtH = (h) => (h == null ? '—' : `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`);
const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const typeInfo = (t) => TYPES[t] || TYPES.other;

function bar(value, max, color, label) {
  const p = pct(value, max);
  return `<div class="bar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(label)}"><i style="width:${p}%${color ? `;background:${color}` : ''}"></i></div>`;
}
function levelDots(n) {
  return `<span class="level" aria-label="${['', 'Easy', 'Medium', 'Hard'][n]}">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------------------------------------------------------------- UI state
const ui = {
  tab: 'today',
  period: 'this', // this | last (Today tab)
  trainFilter: 'all',
  strava: { configured: null, connected: false, athlete: null },
  syncing: false,
  notice: null, // { kind: 'ok'|'err', text }
  undo: null, // saved workouts before the last Apple Health import
  flash: null, // goal row key to flash once
};

// Points before a change, so we can celebrate goals reached.
function snapshot() {
  const t = today();
  const w = weekSummary(S, weekStart(t), t);
  return { points: w.points, won: w.won, hits: rowHits(w, t) };
}
function rowHits(w, t) {
  const g = S.goals;
  return {
    workouts: w.workouts.length >= g.workoutsPerWeek,
    minutes: w.minutes >= g.minutesPerWeek,
    water: waterOn(S, t) >= g.waterMl,
    protein: proteinOn(S, t) >= g.proteinG,
    sleep: (S.sleep[t]?.hours ?? 0) >= g.sleepH,
  };
}
function commit(before) {
  save();
  if (before) {
    const after = snapshot();
    const gained = after.points - before.points;
    const newly = Object.keys(after.hits).find((k) => after.hits[k] && !before.hits[k]);
    if (after.won && !before.won) toast('🏆 You won the week!');
    else if (newly) toast(`✓ ${newly[0].toUpperCase()}${newly.slice(1)} goal hit${gained > 0 ? ` · +${gained} pts` : ''}`);
    else if (gained > 0) toast(`+${gained} pts`);
    if (newly) ui.flash = newly;
  }
  if (!storageOk) toast('⚠ Couldn\'t save: storage is full or blocked');
  render();
}

// ---------------------------------------------------------------- TODAY
function goalRow(key, name, color, valueHtml, value, max, unitText, footRight, hit) {
  return `<div class="row${ui.flash === key ? ' flash' : ''}" data-row="${key}">
    <div class="head"><span class="name"><span class="dot" style="background:${color}"></span>${name}</span><span class="val num">${valueHtml}</span></div>
    ${bar(value, max, color === 'var(--green)' ? '' : color, `${name}: ${pct(value, max)}% of goal`)}
    <div class="foot"><span>${unitText}</span>${hit ? '<span class="won">✓ Goal hit</span>' : `<span>${footRight}</span>`}</div>
  </div>`;
}

function renderToday() {
  const t = today();
  const g = S.goals;
  const isThis = ui.period === 'this';
  const start = isThis ? weekStart(t) : addDays(weekStart(t), -7);
  const w = weekSummary(S, start, isThis ? t : undefined);
  const streak = weekStreak(S, t);
  const weeks = recentWeeks(S, t, 8);

  // Water / protein / sleep show today when viewing this week, else the week's tally.
  const water = isThis ? waterOn(S, t) : w.waterDaysHit;
  const protein = isThis ? proteinOn(S, t) : w.proteinDaysHit;
  const lastNight = S.sleep[t]?.hours ?? null;

  let hint;
  if (!isThis) hint = w.won ? '<b>Week won</b> 🏆' : `<b>${w.pct}%</b> of the goal`;
  else if (w.won) hint = '<b>Week won</b> 🏆 keep stacking points';
  else if (w.workoutsToGo > 0) hint = `${plural(w.daysLeft, 'day')} left · <b>${plural(w.workoutsToGo, 'workout')}</b> to go`;
  else hint = `${plural(w.daysLeft, 'day')} left · <b>${w.goalPoints - w.points} pts</b> to win`;

  let notice = '';
  if (ui.notice) {
    notice = `<div class="notice ${ui.notice.kind}" role="status"><span class="ico" aria-hidden="true">${ui.notice.kind === 'ok' ? '✓' : '!'}</span><span>${esc(ui.notice.text)}</span>${ui.undo ? '<button class="act" data-action="undo-import">Undo</button>' : ''}<button class="act" data-action="dismiss-notice">OK</button></div>`;
  } else if (ui.strava.configured && !ui.strava.connected) {
    notice = '<div class="notice"><span class="ico" aria-hidden="true">!</span><span>Connect Strava to import your runs and rides.</span><button class="act" data-action="strava-connect">Connect</button></div>';
  } else if (!ui.strava.connected && !S.health.lastImport) {
    notice = '<div class="notice"><span class="ico" aria-hidden="true">!</span><span>Bring in your Apple Watch workouts automatically.</span><button class="act" data-action="health-setup">Set up</button></div>';
  }

  return `
  <div class="chips" role="group" aria-label="Week">
    <button class="chip" data-action="period" data-value="this" aria-pressed="${isThis}">This week</button>
    <button class="chip" data-action="period" data-value="last" aria-pressed="${!isThis}">Last week</button>
    <button class="chip" data-action="strava-sync" aria-pressed="false" ${ui.strava.connected ? '' : 'hidden'}>${ui.syncing ? 'Syncing…' : '↻ Sync Strava'}</button>
  </div>

  <section class="score${w.won ? ' won' : ''}" aria-label="Weekly scoreboard">
    <div class="score-row">
      <div class="side"><div class="label">${isThis ? 'This week' : 'Last week'}</div><div class="big num">${w.points}</div><div class="sub">points</div></div>
      <div class="vs">VS</div>
      <div class="side right"><div class="label">Goal</div><div class="big num">${w.goalPoints}</div><div class="sub">to win the week</div></div>
    </div>
    ${bar(w.points, w.goalPoints, '', 'Week progress')}
    <div class="hint"><span><b>${w.pct}%</b> there · <button class="link-btn" data-action="how-points">How points work</button></span><span>${hint}</span></div>
  </section>

  ${notice}

  <h2 class="section-title">Goals <small>actual vs goal</small></h2>
  <div class="rows">
    ${goalRow('workouts', 'Workouts', 'var(--green)', `${w.workouts.length} <span class="of">/ ${g.workoutsPerWeek}</span>`,
      w.workouts.length, g.workoutsPerWeek, isThis ? 'this week' : 'last week', `${w.workoutsToGo} to go`, w.workouts.length >= g.workoutsPerWeek)}
    ${goalRow('minutes', 'Minutes', 'var(--green)', `${w.minutes} <span class="of">/ ${g.minutesPerWeek}</span>`,
      w.minutes, g.minutesPerWeek, `min ${isThis ? 'this' : 'last'} week`, `${Math.max(0, g.minutesPerWeek - w.minutes)} min to go`, w.minutes >= g.minutesPerWeek)}
    ${isThis
      ? goalRow('water', 'Water', 'var(--water)', `${fmtL(water)} <span class="of">/ ${fmtL(g.waterMl)} L</span>`, water, g.waterMl,
        `today · ${w.waterDaysHit}/7 days hit`, `${Math.ceil(Math.max(0, g.waterMl - water) / 250)} glasses to go`, water >= g.waterMl)
      : goalRow('water', 'Water', 'var(--water)', `${water} <span class="of">/ 7 days</span>`, water, 7, `days at ${fmtL(g.waterMl)} L`, '', water === 7)}
    ${isThis
      ? goalRow('protein', 'Protein', 'var(--food)', `${Math.round(protein)} <span class="of">/ ${g.proteinG} g</span>`, protein, g.proteinG,
        `today · ${w.proteinDaysHit}/7 days hit`, `${Math.max(0, Math.round(g.proteinG - protein))} g to go`, protein >= g.proteinG)
      : goalRow('protein', 'Protein', 'var(--food)', `${protein} <span class="of">/ 7 days</span>`, protein, 7, `days at ${g.proteinG} g`, '', protein === 7)}
    ${isThis
      ? goalRow('sleep', 'Sleep', 'var(--sleep)', `${fmtH(lastNight)} <span class="of">/ ${fmtH(g.sleepH)}</span>`, lastNight ?? 0, g.sleepH,
        `last night · avg ${fmtH(w.avgSleep)}`, lastNight == null ? '<button class="link-btn" data-action="log-sleep">Log sleep</button>' : `${fmtH(g.sleepH - lastNight)} short`, lastNight != null && lastNight >= g.sleepH)
      : goalRow('sleep', 'Sleep', 'var(--sleep)', `${w.sleepDaysHit} <span class="of">/ 7 nights</span>`, w.sleepDaysHit, 7, `nights at ${fmtH(g.sleepH)} · avg ${fmtH(w.avgSleep)}`, '', w.sleepDaysHit === 7)}
  </div>

  <h2 class="section-title">Quick log</h2>
  <div class="quick">
    <button class="qbtn" data-action="water" data-ml="250"><span aria-hidden="true">💧</span>+250 ml</button>
    <button class="qbtn" data-action="add-meal"><span aria-hidden="true">🍽️</span>Meal</button>
    <button class="qbtn" data-action="log-sleep"><span aria-hidden="true">🌙</span>Sleep</button>
  </div>

  <div class="streak">
    <div class="big num">${streak}</div>
    <div>
      <div style="font-weight:600">${streak === 1 ? 'week' : 'weeks'} won in a row</div>
      <div class="weeks" role="img" aria-label="Last 8 weeks: ${weeks.filter((x) => x.won).length} won">${weeks.map((x) => `<i class="${x.current ? `now${x.won ? ' on' : ''}` : x.won ? '' : 'off'}"></i>`).join('')}</div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- TRAIN
function workoutItem(w) {
  const [label, icon] = typeInfo(w.type);
  const bits = [fmtDate(w.date), w.durationMin ? `${w.durationMin} min` : null, w.distanceKm ? `${w.distanceKm} km` : null].filter(Boolean).join(' · ');
  return `<li><button class="item" data-action="open-workout" data-id="${esc(w.id)}" aria-label="${esc(w.title || label)}, ${esc(bits)}">
    <span class="ico" aria-hidden="true">${icon}</span>
    <span class="grow"><div class="title">${esc(w.title || label)}</div><div class="sub">${esc(bits)}</div></span>
    ${w.stravaId ? '<span class="tag strava">via Strava</span>' : w.healthKey ? '<span class="tag health">Apple Health</span>' : ''}
  </button></li>`;
}

function stravaCard() {
  const s = ui.strava;
  if (s.configured === null) return '';
  if (!s.configured) {
    return `<div class="card"><h3>Strava</h3><p class="small muted" style="margin:4px 0 0">Strava isn't set up on this website yet. Follow the "Connect Strava" steps in the README to add your Strava keys in Netlify.</p></div>`;
  }
  if (!s.connected) {
    return `<div class="card card-row"><div class="grow"><h3>Strava</h3><div class="small muted">Import your runs, rides and other activities automatically.</div></div><button class="btn strava" data-action="strava-connect">Connect</button></div>`;
  }
  const last = S.strava.lastSync ? `Last synced ${new Date(S.strava.lastSync).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not synced yet';
  return `<div class="card card-row"><div class="grow"><h3>Strava <span class="tag strava">Connected</span></h3><div class="small muted">${esc(s.athlete?.name ? `${s.athlete.name} · ` : '')}${last}</div></div>
    <button class="btn" data-action="strava-sync" ${ui.syncing ? 'disabled' : ''}>${ui.syncing ? 'Syncing…' : 'Sync'}</button></div>`;
}

function healthCard() {
  const h = S.health;
  if (!h.lastImport) {
    return `<div class="card card-row"><div class="grow"><h3>Apple Health</h3><div class="small muted">Send your Apple Watch and Health workouts here with an iPhone Shortcut. Free, about 10 minutes to set up.</div></div>
      <button class="btn primary" data-action="health-setup">Set up</button></div>`;
  }
  const when = new Date(h.lastImport).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return `<div class="card card-row"><div class="grow"><h3>Apple Health <span class="tag health">On</span></h3><div class="small muted">Last import ${esc(when)} · ${plural(h.imported, 'workout')} so far</div></div>
    <button class="btn" data-action="health-setup">Steps</button></div>`;
}

function renderTrain() {
  const filters = [['all', 'All'], ['strength', 'Strength'], ['run', 'Run'], ['hiit', 'HIIT'], ['ride', 'Ride'], ['mobility', 'Recovery']];
  const list = PRESETS.filter((p) => ui.trainFilter === 'all' || p.type === ui.trainFilter
    || (ui.trainFilter === 'mobility' && (p.type === 'mobility' || p.type === 'walk')));
  const recent = [...S.workouts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  return `
  <div class="chips" role="group" aria-label="Workout type">
    ${filters.map(([k, l]) => `<button class="chip" data-action="train-filter" data-value="${k}" aria-pressed="${ui.trainFilter === k}">${l}</button>`).join('')}
  </div>
  <div style="padding:16px 16px 0"><button class="btn primary block" data-action="log-workout">+ Log a workout</button></div>

  <h2 class="section-title">Pre-set workouts <small>tap Start to follow along</small></h2>
  <div class="wcards">
    ${list.map((p) => `<div class="wcard">
      <span class="ico" aria-hidden="true">${typeInfo(p.type)[1]}</span>
      <div class="grow"><h3>${esc(p.name)}</h3><div class="meta"><span>${p.durationMin} min</span>${levelDots(p.level)}<span>${esc(p.focus)}</span></div></div>
      <button class="btn primary" data-action="start-preset" data-id="${p.id}" aria-label="Start ${esc(p.name)}">Start</button>
    </div>`).join('')}
  </div>

  <h2 class="section-title">Apple Health</h2>
  ${healthCard()}
  ${ui.strava.configured ? `<h2 class="section-title">Strava</h2>${stravaCard()}` : ''}

  <h2 class="section-title">Recent workouts <small>${S.workouts.length} total</small></h2>
  ${recent.length ? `<ul class="list">${recent.map(workoutItem).join('')}</ul>` : '<div class="empty">No workouts yet. Start a pre-set workout or log one.</div>'}`;
}

// ---------------------------------------------------------------- FUEL
function renderFuel() {
  const t = today();
  const g = S.goals;
  const water = waterOn(S, t);
  const protein = proteinOn(S, t);
  const kcal = kcalOn(S, t);
  const meals = S.meals.filter((m) => m.date === t);
  const glasses = Math.ceil(g.waterMl / 250);
  const recentNames = [...new Map([...S.meals].reverse().map((m) => [m.name.toLowerCase(), m])).values()].slice(0, 6);
  const w = weekSummary(S, weekStart(t), t);

  return `
  <h2 class="section-title">Water <small>today</small></h2>
  <div class="card">
    <div class="metric"><span class="big num">${fmtL(water)}</span><span class="of">/ ${fmtL(g.waterMl)} L</span>${water >= g.waterMl ? '<span class="won" style="margin-left:auto">✓ Goal hit</span>' : ''}</div>
    <div style="margin-top:12px">${bar(water, g.waterMl, 'var(--water)', 'Water today')}</div>
    <div class="glasses" aria-hidden="true">${Array.from({ length: glasses }, (_, i) => `<i class="${i < Math.floor(water / 250) ? 'on' : ''}"></i>`).join('')}</div>
    <div class="btn-row">
      <button class="btn" data-action="water" data-ml="-250" ${water ? '' : 'disabled'} aria-label="Remove 250 ml">−</button>
      <button class="btn" data-action="water" data-ml="250">+250 ml</button>
      <button class="btn" data-action="water" data-ml="500">+500 ml</button>
    </div>
  </div>

  <h2 class="section-title">Food <small>today</small></h2>
  <div class="card">
    <div class="row" style="padding:0;background:none">
      <div class="head"><span class="name"><span class="dot" style="background:var(--food)"></span>Protein</span><span class="val num">${Math.round(protein)} <span class="of">/ ${g.proteinG} g</span></span></div>
      ${bar(protein, g.proteinG, 'var(--food)', 'Protein today')}
    </div>
    <div class="row" style="padding:12px 0 0;background:none">
      <div class="head"><span class="name"><span class="dot" style="background:var(--text-2)"></span>Calories</span><span class="val num">${Math.round(kcal)} <span class="of">/ ${g.caloriesKcal}</span></span></div>
      ${bar(kcal, g.caloriesKcal, 'var(--text-2)', 'Calories today')}
    </div>
    <div class="btn-row"><button class="btn primary" data-action="add-meal">+ Add meal</button></div>
    ${recentNames.length ? `<div class="small muted" style="margin-top:12px">Add again:</div><div class="chips" style="background:none;padding:8px 0 0">${recentNames.map((m) => `<button class="chip" data-action="repeat-meal" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  </div>
  ${meals.length ? `<ul class="list">${meals.map((m) => `<li><button class="item" data-action="open-meal" data-id="${esc(m.id)}">
      <span class="ico" aria-hidden="true">🍽️</span>
      <span class="grow"><div class="title">${esc(m.name)}</div><div class="sub">${esc(m.slot)} · ${Math.round(m.kcal || 0)} kcal · ${Math.round(m.proteinG || 0)} g protein</div></span>
    </button></li>`).join('')}</ul>` : '<div class="empty">No meals logged today.</div>'}

  <h2 class="section-title">This week</h2>
  <div class="card">
    <div class="checks">
      <span></span>${w.days.map((d) => `<span class="h">${DAYS[weekday(d.date)][0]}</span>`).join('')}
      <span class="k">Water</span>${w.days.map((d) => `<span class="c${d.waterHit ? ' on' : ''}" style="${d.waterHit ? 'background:var(--water)' : ''}" title="${fmtDate(d.date)}: ${fmtL(d.water)} L">${d.waterHit ? '✓' : ''}</span>`).join('')}
      <span class="k">Protein</span>${w.days.map((d) => `<span class="c${d.proteinHit ? ' on' : ''}" style="${d.proteinHit ? 'background:var(--food)' : ''}" title="${fmtDate(d.date)}: ${Math.round(d.protein)} g">${d.proteinHit ? '✓' : ''}</span>`).join('')}
    </div>
    <p class="small muted" style="margin:12px 0 0">Each day you hit a goal earns ${POINTS.dailyGoal} points.</p>
  </div>`;
}

// ---------------------------------------------------------------- RECOVER
function renderRecover() {
  const t = today();
  const g = S.goals;
  const r = recovery(S, t);
  const night = S.sleep[t];
  const check = S.checkins[t] || {};
  const nights = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const maxH = Math.max(g.sleepH + 1, ...nights.map((d) => S.sleep[d]?.hours || 0));
  const [label, advice] = r ? RECOVERY_TEXT[r.level] : ['No data yet', 'Log last night\'s sleep and how you feel to get your recovery score.'];
  const rate = (field, value) => `<div class="rating" role="group" aria-label="${field}">${[1, 2, 3, 4, 5].map((n) => `<button data-action="checkin" data-field="${field}" data-value="${n}" aria-pressed="${value === n}">${n}</button>`).join('')}</div>`;

  return `
  <h2 class="section-title">Recovery <small>today</small></h2>
  <div class="card">
    <div class="metric"><span class="big num" style="color:${r ? (r.level === 'ready' ? 'var(--green)' : r.level === 'steady' ? 'var(--warn)' : 'var(--danger)') : 'var(--text-2)'}">${r ? r.score : '—'}</span><span class="of">/ 100</span></div>
    <div style="margin:12px 0 10px">${bar(r?.score ?? 0, 100, 'var(--sleep)', 'Recovery score')}</div>
    <div style="font-weight:700">${label}</div>
    <div class="small muted">${advice}</div>
    ${r?.level === 'easy' ? '<div class="btn-row"><button class="btn" data-action="start-preset" data-id="mobility-20">Start mobility flow</button></div>' : ''}
  </div>

  <h2 class="section-title">Last night</h2>
  <div class="card card-row">
    <div class="grow">
      <div class="metric"><span class="big num" style="font-size:36px">${fmtH(night?.hours ?? null)}</span><span class="of">/ ${fmtH(g.sleepH)}</span></div>
      <div class="small muted">${night?.quality ? `Sleep quality ${night.quality}/5` : 'Not logged yet'}</div>
    </div>
    <button class="btn ${night ? '' : 'primary'}" data-action="log-sleep">${night ? 'Edit' : 'Log sleep'}</button>
  </div>

  <h2 class="section-title">How do you feel?</h2>
  <div class="card form">
    <div class="field">Energy (1 = drained, 5 = full of energy)${rate('energy', check.energy)}</div>
    <div class="field">Soreness (1 = none, 5 = very sore)${rate('soreness', check.soreness)}</div>
  </div>

  <h2 class="section-title">Sleep this week <small>goal ${fmtH(g.sleepH)}</small></h2>
  <div class="card">
    <div class="days" role="img" aria-label="Sleep over the last 7 nights">
      <div class="goal-line" style="bottom:${Math.round(23 + (g.sleepH / maxH) * 96)}px"><span>goal</span></div>
      ${nights.map((d) => {
        const h = S.sleep[d]?.hours;
        return `<div class="col" title="${fmtDate(d)}: ${fmtH(h ?? null)}"><div class="b${h == null ? ' miss' : ''}" style="height:${h ? Math.round((h / maxH) * 96) : 2}px;${h != null && h >= g.sleepH ? 'background:var(--green)' : ''}"></div><span class="lbl">${DAYS[weekday(d)]}</span></div>`;
      }).join('')}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- up-next bar
function renderUpNext() {
  const el = $('#up-next');
  if (ui.tab !== 'today') { el.hidden = true; return; }
  const p = suggestPreset(S, PRESETS, today());
  el.hidden = false;
  el.innerHTML = `<div><div class="handle" aria-hidden="true"></div><div class="next">
    <div><div class="small muted">Up next · pre-set · ${p.durationMin} min</div><b>${esc(p.name)}</b></div>
    <button class="btn primary" data-action="start-preset" data-id="${p.id}">Start</button></div></div>`;
}

// ---------------------------------------------------------------- render
const VIEWS = { today: renderToday, train: renderTrain, fuel: renderFuel, recover: renderRecover };
function render() {
  document.querySelectorAll('.tabs a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.tab === ui.tab));
  if (document.querySelector('.tabs a[aria-current]')) document.querySelector('.tabs a[aria-current]').setAttribute('aria-current', 'page');
  $('#view').innerHTML = VIEWS[ui.tab]();
  renderUpNext();
  $('#profile-btn').classList.toggle('has-update', Boolean(ui.notice));
  if (ui.flash) setTimeout(() => { $(`[data-row="${ui.flash}"]`)?.classList.remove('flash'); ui.flash = null; }, 900);
}

function route() {
  if (handleHealthImport()) { ui.tab = 'today'; render(); window.scrollTo(0, 0); return; }
  const tab = location.hash.replace('#', '');
  ui.tab = VIEWS[tab] ? tab : 'today';
  render();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- sheets
const sheet = $('#sheet');
let sheetForms = {};
function openSheet(title, html, forms = {}) {
  $('#sheet-title').textContent = title;
  $('#sheet-body').innerHTML = html;
  sheetForms = forms;
  if (!sheet.open) sheet.showModal();
  // Start at the top, and don't pop up the phone keyboard until a box is tapped.
  $('.sheet-inner').scrollTop = 0;
  $('[data-action=close-sheet]', sheet).focus();
}
const closeSheet = () => sheet.open && sheet.close();
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); }); // tap outside
// Pre-set workout sheet: live progress bar as exercises are ticked.
sheet.addEventListener('change', (e) => {
  if (!e.target.closest('.ex-list')) return;
  const boxes = [...$('#sheet-body').querySelectorAll('.ex-list input')];
  const done = boxes.filter((b) => b.checked).length;
  const pctDone = pct(done, boxes.length);
  $('#ex-count').innerHTML = `${done} <span class="of">/ ${boxes.length}</span>`;
  const b = $('#ex-bar');
  b.setAttribute('aria-valuenow', pctDone);
  b.firstElementChild.style.width = `${pctDone}%`;
});
sheet.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form || !sheetForms[form.dataset.form]) return;
  e.preventDefault();
  const err = sheetForms[form.dataset.form](Object.fromEntries(new FormData(form)), form);
  if (typeof err === 'string') { form.querySelector('.form-error').textContent = err; return; }
  closeSheet();
});

const typeOptions = (sel) => Object.entries(TYPES).map(([k, [l]]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${l}</option>`).join('');
const num = (v) => (v === '' || v == null ? null : Number(v));

function workoutForm(w = {}) {
  const editing = Boolean(w.id);
  openSheet(editing ? 'Edit workout' : 'Log a workout', `
    <form class="form" data-form="workout">
      ${w.stravaId || w.healthKey ? `<p class="small muted" style="margin:0">Imported from ${w.stravaId ? 'Strava' : 'Apple Health'}. Your edits are kept on future imports.</p>` : ''}
      <div class="two">
        <label>Type<select name="type">${typeOptions(w.type || 'strength')}</select></label>
        <label>Date<input type="date" name="date" required value="${esc(w.date || today())}" max="${today()}"></label>
      </div>
      <label>Title<input name="title" value="${esc(w.title || '')}" placeholder="e.g. Morning run"></label>
      <div class="two">
        <label>Minutes<input type="number" name="durationMin" min="1" max="1440" inputmode="numeric" required value="${esc(w.durationMin ?? '')}"></label>
        <label>Distance (km)<input type="number" name="distanceKm" min="0" step="0.01" inputmode="decimal" value="${esc(w.distanceKm ?? '')}"></label>
      </div>
      <label>Notes<textarea name="notes" placeholder="How did it feel?">${esc(w.notes || '')}</textarea></label>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">${editing ? 'Save' : 'Log workout · +100 pts'}</button>
      ${editing ? `<button type="button" class="btn danger block" data-action="delete-workout" data-id="${esc(w.id)}">Delete workout</button>` : ''}
    </form>`, {
    workout: (f) => {
      const minutes = num(f.durationMin);
      if (!minutes || minutes < 1) return 'Enter how many minutes it took.';
      const before = snapshot();
      const data = { type: f.type, date: f.date, title: f.title.trim(), durationMin: Math.round(minutes), distanceKm: num(f.distanceKm), notes: f.notes.trim() };
      if (editing) Object.assign(S.workouts.find((x) => x.id === w.id), data);
      else S.workouts.push({ id: uid(), source: 'manual', presetId: w.presetId, ...data });
      commit(before);
      return null;
    },
  });
}

function presetSheet(p) {
  openSheet(p.name, `
    <form class="form" data-form="preset">
      <div class="small muted">${typeInfo(p.type)[0]} · ${p.durationMin} min · ${esc(p.focus)}</div>
      <div>
        <div class="row" style="padding:0;background:none"><div class="head"><span class="name">Workout progress</span><span class="val num" id="ex-count" style="font-size:20px">0 <span class="of">/ ${p.exercises.length}</span></span></div>
        <div class="bar" id="ex-bar" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Workout progress"><i style="width:0%"></i></div></div>
      </div>
      <ul class="ex-list">${p.exercises.map(([name, detail], i) => `<li><label><input type="checkbox" name="ex${i}"><span>${esc(name)}</span><span class="d">${esc(detail)}</span></label></li>`).join('')}</ul>
      <label>Minutes it took<input type="number" name="durationMin" min="1" max="1440" inputmode="numeric" value="${p.durationMin}"></label>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">Finish & log · +100 pts</button>
    </form>`, {
    preset: (f) => {
      const before = snapshot();
      const done = Object.keys(f).filter((k) => k.startsWith('ex')).length;
      S.workouts.push({
        id: uid(), source: 'manual', presetId: p.id, type: p.type === 'walk' ? 'walk' : p.type, date: today(), title: p.name,
        durationMin: Math.max(1, Math.round(num(f.durationMin) || p.durationMin)),
        notes: `${done}/${p.exercises.length} exercises done`,
      });
      commit(before);
      return null;
    },
  });
}

function mealForm(m = {}) {
  const editing = Boolean(m.id);
  const hour = new Date().getHours();
  const slot = m.slot || (hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 21 ? 'Dinner' : 'Snack');
  openSheet(editing ? 'Edit meal' : 'Add meal', `
    <form class="form" data-form="meal">
      <label>What did you eat?<input name="name" required maxlength="80" value="${esc(m.name || '')}" placeholder="e.g. Chicken rice bowl"></label>
      <div class="two">
        <label>Calories<input type="number" name="kcal" min="0" max="10000" inputmode="numeric" value="${esc(m.kcal ?? '')}"></label>
        <label>Protein (g)<input type="number" name="proteinG" min="0" max="500" inputmode="numeric" value="${esc(m.proteinG ?? '')}"></label>
      </div>
      <label>Meal<select name="slot">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((s) => `<option ${s === slot ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">${editing ? 'Save' : 'Add meal'}</button>
      ${editing ? `<button type="button" class="btn danger block" data-action="delete-meal" data-id="${esc(m.id)}">Delete meal</button>` : ''}
    </form>`, {
    meal: (f) => {
      if (!f.name.trim()) return 'Give the meal a name.';
      const before = snapshot();
      const data = { name: f.name.trim(), kcal: num(f.kcal) || 0, proteinG: num(f.proteinG) || 0, slot: f.slot };
      if (editing) Object.assign(S.meals.find((x) => x.id === m.id), data);
      else S.meals.push({ id: uid(), date: today(), ...data });
      commit(before);
      return null;
    },
  });
}

function sleepForm() {
  const t = today();
  const cur = S.sleep[t] || {};
  const h = cur.hours != null ? Math.floor(cur.hours) : 7;
  const m = cur.hours != null ? Math.round((cur.hours % 1) * 60) : 30;
  openSheet('Log last night\'s sleep', `
    <form class="form" data-form="sleep">
      <div class="two">
        <label>Hours<input type="number" name="h" min="0" max="16" inputmode="numeric" required value="${h}"></label>
        <label>Minutes<input type="number" name="m" min="0" max="59" step="5" inputmode="numeric" value="${m}"></label>
      </div>
      <div class="field">Sleep quality (1 = awful, 5 = great)
        <div class="rating" role="radiogroup">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-action="pick-quality" data-value="${n}" aria-pressed="${cur.quality === n}">${n}</button>`).join('')}</div>
        <input type="hidden" name="quality" value="${cur.quality || ''}">
      </div>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">Save sleep</button>
      ${cur.hours != null ? '<button type="button" class="btn danger block" data-action="delete-sleep">Remove</button>' : ''}
    </form>`, {
    sleep: (f) => {
      const hours = (num(f.h) || 0) + (num(f.m) || 0) / 60;
      if (hours <= 0 || hours > 16) return 'Enter between a few minutes and 16 hours.';
      const before = snapshot();
      S.sleep[t] = { hours: Math.round(hours * 100) / 100, quality: num(f.quality) || null };
      commit(before);
      return null;
    },
  });
}

function profileSheet() {
  const g = S.goals;
  const s = ui.strava;
  openSheet('Profile & goals', `
    <form class="form" data-form="goals">
      <div class="two">
        <label>Workouts / week<input type="number" name="workoutsPerWeek" min="1" max="14" required value="${g.workoutsPerWeek}"></label>
        <label>Minutes / week<input type="number" name="minutesPerWeek" min="10" max="3000" step="10" required value="${g.minutesPerWeek}"></label>
      </div>
      <div class="two">
        <label>Water / day (L)<input type="number" name="waterL" min="0.5" max="8" step="0.1" required value="${g.waterMl / 1000}"></label>
        <label>Sleep / night (h)<input type="number" name="sleepH" min="4" max="12" step="0.25" required value="${g.sleepH}"></label>
      </div>
      <div class="two">
        <label>Protein / day (g)<input type="number" name="proteinG" min="10" max="400" required value="${g.proteinG}"></label>
        <label>Calories / day<input type="number" name="caloriesKcal" min="800" max="8000" step="50" required value="${g.caloriesKcal}"></label>
      </div>
      <div class="form-error" role="alert"></div>
      <button class="btn primary block">Save goals</button>
    </form>

    <h2 class="section-title" style="padding:24px 0 10px">Apple Health</h2>
    <div class="panel card-row"><div class="grow small muted">${S.health.lastImport ? `Last import ${esc(new Date(S.health.lastImport).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}` : 'Not set up yet'}</div><button type="button" class="btn" data-action="health-setup">Setup steps</button></div>

    ${!s.configured ? '' : `<h2 class="section-title" style="padding:24px 0 10px">Strava</h2>
    <div class="panel">
      ${s.connected ? `<div class="card-row"><div class="grow small">Connected${s.athlete?.name ? ` as <b>${esc(s.athlete.name)}</b>` : ''}</div><button type="button" class="btn danger" data-action="strava-disconnect">Disconnect</button></div>`
          : '<button type="button" class="btn strava block" data-action="strava-connect">Connect with Strava</button>'}
    </div>`}

    <h2 class="section-title" style="padding:24px 0 10px">Your data</h2>
    <div class="panel small muted" style="margin-bottom:10px">Everything you log is saved in this browser on this device. Export a backup to move it to another phone or browser.</div>
    <div class="btn-row" style="margin-top:0">
      <button type="button" class="btn" data-action="export">Export backup</button>
      <label class="btn" style="cursor:pointer">Import backup<input type="file" accept="application/json,.json" data-action="import" hidden></label>
    </div>
    <button type="button" class="btn danger block" style="margin-top:10px" data-action="reset">Delete all my data</button>`, {
    goals: (f) => {
      const v = {
        workoutsPerWeek: Math.round(num(f.workoutsPerWeek)), minutesPerWeek: Math.round(num(f.minutesPerWeek)),
        waterMl: Math.round(num(f.waterL) * 1000), sleepH: num(f.sleepH), proteinG: Math.round(num(f.proteinG)), caloriesKcal: Math.round(num(f.caloriesKcal)),
      };
      if (Object.values(v).some((x) => !Number.isFinite(x) || x <= 0)) return 'Please fill in every goal.';
      S.goals = { ...S.goals, ...v };
      commit();
      toast('Goals saved');
      return null;
    },
  });
}

function howPointsSheet() {
  const g = S.goals;
  const w = weekSummary(S, weekStart(today()), today());
  const b = w.breakdown;
  openSheet('How points work', `
    <div class="panel">
      <ul class="list" style="gap:0">
        <li style="padding:10px 0;background:none"><span class="grow">Each workout (up to ${g.workoutsPerWeek}/week)</span><b class="num">${POINTS.workout}</b></li>
        <li style="padding:10px 0;background:none"><span class="grow">Hit your weekly minutes</span><b class="num">${POINTS.minutesGoal}</b></li>
        <li style="padding:10px 0;background:none"><span class="grow">Each day you hit your water goal</span><b class="num">${POINTS.dailyGoal}</b></li>
        <li style="padding:10px 0;background:none"><span class="grow">Each day you hit your protein goal</span><b class="num">${POINTS.dailyGoal}</b></li>
        <li style="padding:10px 0;background:none"><span class="grow">Each night you hit your sleep goal</span><b class="num">${POINTS.dailyGoal}</b></li>
      </ul>
    </div>
    <p class="small muted">The most you can score this week is <b>${w.maxPoints}</b>. Reach ${Math.round(WIN_SHARE * 100)}% of that (<b>${w.goalPoints}</b>) to win the week and grow your streak. Change your goals from the ME button.</p>
    <h2 class="section-title" style="padding:12px 0 8px">This week so far</h2>
    <div class="panel small num">
      Workouts ${b.workouts} · Minutes ${b.minutes} · Water ${b.water} · Protein ${b.protein} · Sleep ${b.sleep} = <b>${w.points}</b>
    </div>`);
}

// ---------------------------------------------------------------- Apple Health
const importLink = () => `${location.origin}/#import=`;

function healthSetupSheet() {
  const step = (n, title, body) => `<li class="step"><span class="n">${n}</span><div><b>${title}</b>${body}</div></li>`;
  const pill = (t) => `<span class="pill">${t}</span>`;
  openSheet('Apple Health setup', `
    <p class="small muted" style="margin-top:0">You'll build a small Shortcut on your iPhone that sends your last 7 days of workouts from Apple Health to Pulse. Do this on your iPhone, in the <b>Shortcuts</b> app (it comes with iOS). Workouts already sent are never added twice.</p>
    <h3 class="sub-h">Part 1: build the Shortcut</h3>
    <ol class="steps">
      ${step(1, 'Start a new Shortcut', `<p>Open <b>Shortcuts</b>, tap the <b>Shortcuts</b> tab, then <b>+</b> at the top right. Tap the name at the top and call it ${pill('Send to Pulse')}.</p>`)}
      ${step(2, 'Find your workouts', `<p>Tap <b>Search Actions</b>, type ${pill('Find Workouts')} and tap it. Tap <b>Add Filter</b> and set it to ${pill('Start Date')} ${pill('is in the last')} ${pill('7 days')}.</p><p class="muted">The first time, iPhone asks to let Shortcuts read Health workouts: tap Allow.</p>`)}
      ${step(3, 'Go through each workout', `<p>Search for ${pill('Repeat with Each')} and add it. It fills in <b>Workouts</b> by itself.</p>`)}
      ${step(4, 'Format the start time', `<p>Inside the repeat (between <b>Repeat</b> and <b>End Repeat</b>), add ${pill('Format Date')}. Tap its date, choose <b>Repeat Item</b>, then tap <b>Repeat Item</b> again and pick <b>Start Date</b>. Tap <b>Date Format</b> and choose ${pill('ISO 8601')}, with <b>Include ISO 8601 Time</b> on.</p>`)}
      ${step(5, 'Write one line per workout', `<p>Still inside the repeat, add ${pill('Text')}. In the text box, insert these, with a space, a <b>|</b> and a space between each:</p>
        <p>${pill('Formatted Date')} | ${pill('Repeat Item → Type')} | ${pill('Repeat Item → Duration')} | ${pill('Repeat Item → Distance')} | ${pill('Repeat Item → Active Energy')}</p>
        <p class="muted">To insert one: tap the box, tap <b>Repeat Item</b> in the bar above the keyboard, then tap the inserted <b>Repeat Item</b> and pick the detail (Type, Duration…). If Distance or Energy aren't listed, leave them out but keep the | between.</p>`)}
      ${step(6, 'Join the lines', `<p><b>Below End Repeat</b>, add ${pill('Combine Text')}. Set it to <b>Repeat Results</b>, combined with <b>New Lines</b>.</p>`)}
      ${step(7, 'Make it safe for a link', `<p>Add ${pill('URL Encode')}. It uses <b>Combined Text</b> by itself.</p>`)}
      ${step(8, 'Build the link to Pulse', `<p>Add ${pill('Text')}. Paste this, then insert <b>URL Encoded Text</b> straight after it, with no space:</p>
        <div class="copy-box"><code id="import-link">${esc(importLink())}</code><button type="button" class="btn" data-action="copy-link">Copy</button></div>`)}
      ${step(9, 'Open it', `<p>Add ${pill('Open URLs')}. It uses the <b>Text</b> from step 8 by itself. Tap <b>Done</b>.</p>`)}
    </ol>
    <h3 class="sub-h">Part 2: try it</h3>
    <ol class="steps">
      ${step(10, 'Run it once', `<p>Tap the <b>Send to Pulse</b> tile. Safari opens Pulse and shows <b>"Apple Health: … new workouts"</b> at the top of Today. If something looks wrong, tap <b>Undo</b>.</p>`)}
    </ol>
    <h3 class="sub-h">Part 3: make it automatic</h3>
    <ol class="steps">
      ${step(11, 'Run it every day', `<p>In Shortcuts, tap the <b>Automation</b> tab, then <b>+</b> (or <b>New Automation</b>). Choose <b>Time of Day</b>, pick a time such as ${pill('9:00 PM')} and <b>Daily</b>, and choose <b>Run Immediately</b>. Tap <b>Next</b>, then pick <b>Send to Pulse</b>.</p><p class="muted">Pulse then opens briefly each evening and adds the day's workouts. Your data stays on your phone: the workouts go into the link itself, not to any server.</p>`)}
    </ol>
    <p class="small muted">Menus differ a little between iOS versions. If a step doesn't match your screen, open Pulse's README or ask whoever set up the site.</p>
    <button type="button" class="btn block" data-action="close-sheet">Done</button>`);
}

/** Handle a link from the Shortcut: /#import=<encoded lines>. Returns true if one was handled. */
function handleHealthImport() {
  if (!location.hash.startsWith('#import=')) return false;
  let text = '';
  try { text = decodeURIComponent(location.hash.slice('#import='.length).replace(/\+/g, '%20')); } catch { text = ''; }
  history.replaceState(null, '', `${location.pathname}${location.search}#today`);
  const { workouts, skipped } = parseHealthText(text);
  if (!workouts.length) {
    ui.undo = null;
    ui.notice = text.trim()
      ? { kind: 'err', text: `Apple Health: couldn't read the workouts sent (${plural(skipped, 'line')}). Check steps 4–5 of the setup.` }
      : { kind: 'ok', text: 'Apple Health: no workouts in the last 7 days.' };
    S.health.lastImport = new Date().toISOString();
    save();
    return true;
  }
  const backup = JSON.stringify({ workouts: S.workouts, health: S.health });
  const before = snapshot();
  const { added, linked } = mergeHealth(S, workouts);
  S.health.lastImport = new Date().toISOString();
  S.health.imported += added;
  ui.undo = added || linked ? backup : null;
  ui.notice = {
    kind: 'ok',
    text: added || linked
      ? `Apple Health: ${plural(added, 'new workout')}${linked ? `, ${linked} matched to ones already here` : ''}.`
      : 'Apple Health: everything is already up to date.',
  };
  commit(added ? before : null);
  return true;
}

// ---------------------------------------------------------------- Strava
async function stravaStatus() {
  try {
    const r = await fetch('/api/strava/status', { cache: 'no-store' });
    if (!r.ok) throw new Error();
    ui.strava = await r.json();
  } catch {
    ui.strava = { configured: false, connected: false, athlete: null };
  }
}

async function stravaSync({ quiet = false } = {}) {
  if (ui.syncing || !ui.strava.connected) return;
  ui.syncing = true;
  render();
  try {
    // First sync: the last year. After that: from the newest imported activity, minus a day for late uploads.
    const from = S.strava.lastActivityDate ? addDays(S.strava.lastActivityDate, -1) : addDays(today(), -365);
    const after = Math.floor(new Date(`${from}T00:00:00`).getTime() / 1000);
    const r = await fetch(`/api/strava/activities?after=${after}`, { cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { ui.strava.connected = false; throw new Error(data.error || 'Please connect Strava again.'); }
    if (!r.ok) throw new Error(data.error || 'Strava sync failed.');
    const before = snapshot();
    const { added, linked } = mergeStrava(S, data.activities || []);
    S.strava.lastSync = new Date().toISOString();
    ui.syncing = false;
    commit(added || linked ? before : null);
    if (!quiet || added || linked) toast(added || linked ? `Strava: ${plural(added, 'new workout')}${linked ? `, ${linked} matched` : ''}` : 'Strava: up to date');
  } catch (e) {
    ui.syncing = false;
    if (!quiet) ui.notice = { kind: 'err', text: e.message };
    render();
  }
}

function stravaConnect() {
  if (!ui.strava.configured) {
    openSheet('Connect Strava', `<p>Strava isn't set up on this website yet.</p>
      <p class="small muted">Whoever runs the site needs to create a free Strava API app and add its keys in Netlify. The steps are in the README, under "Connect Strava".</p>
      <button class="btn block" data-action="close-sheet">OK</button>`);
    return;
  }
  location.href = '/api/strava/login';
}

// ---------------------------------------------------------------- actions
const actions = {
  'close-sheet': closeSheet,
  profile: profileSheet,
  'how-points': howPointsSheet,
  'dismiss-notice': () => { ui.notice = null; ui.undo = null; render(); },
  'health-setup': healthSetupSheet,
  'copy-link': async () => {
    try { await navigator.clipboard.writeText(importLink()); toast('Link copied'); } catch {
      const r = document.createRange(); r.selectNodeContents($('#import-link'));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      toast('Press and hold to copy');
    }
  },
  'undo-import': () => {
    if (!ui.undo) return;
    const prev = JSON.parse(ui.undo);
    S.workouts = prev.workouts; S.health = prev.health;
    ui.undo = null; ui.notice = null;
    commit(); toast('Import undone');
  },
  period: (el) => { ui.period = el.dataset.value; render(); },
  'train-filter': (el) => { ui.trainFilter = el.dataset.value; render(); },
  water: (el) => {
    const t = today();
    const before = snapshot();
    S.water[t] = Math.max(0, waterOn(S, t) + Number(el.dataset.ml));
    commit(Number(el.dataset.ml) > 0 ? before : null);
  },
  'add-meal': () => mealForm(),
  'open-meal': (el) => mealForm(S.meals.find((m) => m.id === el.dataset.id)),
  'repeat-meal': (el) => {
    const m = S.meals.find((x) => x.id === el.dataset.id);
    if (!m) return;
    const before = snapshot();
    S.meals.push({ ...m, id: uid(), date: today() });
    commit(before);
    toast(`Added ${m.name}`);
  },
  'delete-meal': (el) => {
    S.meals = S.meals.filter((m) => m.id !== el.dataset.id);
    closeSheet(); commit();
  },
  'log-sleep': sleepForm,
  'pick-quality': (el) => {
    el.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === el));
    el.closest('form').elements.quality.value = el.dataset.value;
  },
  'delete-sleep': () => { delete S.sleep[today()]; closeSheet(); commit(); },
  checkin: (el) => {
    const t = today();
    S.checkins[t] = { ...(S.checkins[t] || {}), [el.dataset.field]: Number(el.dataset.value) };
    commit();
  },
  'log-workout': () => workoutForm(),
  'open-workout': (el) => workoutForm(S.workouts.find((w) => w.id === el.dataset.id)),
  'delete-workout': (el) => {
    if (!confirm('Delete this workout?')) return;
    S.workouts = S.workouts.filter((w) => w.id !== el.dataset.id);
    closeSheet(); commit();
  },
  'start-preset': (el) => presetSheet(PRESETS.find((p) => p.id === el.dataset.id)),
  'strava-connect': stravaConnect,
  'strava-sync': () => stravaSync(),
  'strava-disconnect': async () => {
    if (!confirm('Disconnect Strava? Workouts already imported are kept.')) return;
    await fetch('/api/strava/logout', { method: 'POST' }).catch(() => {});
    ui.strava.connected = false;
    closeSheet(); render(); toast('Strava disconnected');
  },
  export: () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `pulse-backup-${today()}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  reset: () => {
    if (!confirm('Delete everything you\'ve logged on this device? This cannot be undone.')) return;
    S = emptyState(); closeSheet(); commit(); toast('All data deleted');
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'INPUT') return;
  const fn = actions[el.dataset.action];
  if (fn) { e.preventDefault(); fn(el); }
});

document.addEventListener('change', async (e) => {
  if (e.target.dataset.action !== 'import') return;
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data !== 'object' || !Array.isArray(data.workouts)) throw new Error();
    if (!confirm('Replace the data on this device with this backup?')) return;
    S = normalise(data);
    closeSheet(); commit(); toast('Backup imported');
  } catch {
    toast('That file isn\'t a Pulse backup');
  }
});

// ---------------------------------------------------------------- start
window.addEventListener('hashchange', route);

(async function start() {
  // Coming back from Strava sign-in?
  const q = new URLSearchParams(location.search);
  if (q.get('strava') === 'connected') ui.notice = { kind: 'ok', text: 'Strava connected. Importing your activities…' };
  if (q.get('strava_error')) ui.notice = { kind: 'err', text: q.get('strava_error') };
  if (q.has('strava') || q.has('strava_error')) history.replaceState(null, '', `${location.pathname}${location.hash || '#today'}`);

  route();
  await stravaStatus();
  render();
  // Pull new activities automatically, at most every 30 minutes.
  const stale = !S.strava.lastSync || Date.now() - Date.parse(S.strava.lastSync) > 30 * 60_000;
  if (ui.strava.connected && (stale || q.get('strava') === 'connected')) {
    await stravaSync({ quiet: q.get('strava') !== 'connected' });
    if (q.get('strava') === 'connected' && ui.notice?.kind === 'ok') ui.notice = null;
    render();
  }
})();

// App shell: hash router, tab bar, global click handling, start-up.
// Routes look like #name, #name/arg or #name/arg?key=value.

import { $, initSheet, closeSheet, toast } from './ui.js';
import { initData } from './data.js';
import * as today from './views/today.js';
import * as train from './views/train.js';
import * as fuel from './views/fuel.js';
import * as recover from './views/recover.js';
import * as log from './views/log.js';
import * as history from './views/history.js';
import * as exercise from './views/exercise.js';
import * as templates from './views/templates.js';
import * as summary from './views/summary.js';
import * as settings from './views/settings.js';
import * as cardio from './views/cardio.js';
import * as stravaView from './views/strava.js';
import * as sleep from './views/sleep.js';
import * as healthSync from './views/health-sync.js';

// Modules with actions/start-up but no page of their own.
const HELPERS = [cardio, stravaView, sleep, healthSync];

// route name → [module, tab to highlight]
export const ROUTES = {
  today: [today, 'today'],
  summary: [summary, 'today'],
  train: [train, 'train'],
  log: [log, 'train'],
  history: [history, 'train'],
  exercise: [exercise, 'train'],
  templates: [templates, 'train'],
  fuel: [fuel, 'fuel'],
  recover: [recover, 'recover'],
  settings: [settings, null],
};

export function parseHash(hash) {
  const [path, qs = ''] = hash.replace(/^#\/?/, '').split('?');
  const [name, ...rest] = path.split('/');
  return { name: ROUTES[name] ? name : 'today', arg: rest.length ? decodeURIComponent(rest.join('/')) : null, query: new URLSearchParams(qs) };
}

let current = parseHash(location.hash);

/** Re-draw the current screen (call after any data change). */
export function render() {
  const [mod, tab] = ROUTES[current.name];
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#view').innerHTML = mod.render(current);
  mod.mount?.(current);
  const bar = $('#action-bar');
  const barHtml = mod.actionBar?.(current) || '';
  bar.hidden = !barHtml;
  bar.innerHTML = barHtml ? `<div>${barHtml}</div>` : '';
}

export function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

function route() {
  healthSync.handleLink(); // a link from the Apple Health Shortcut lands on Today
  const prev = current;
  current = parseHash(location.hash);
  const changed = prev.name !== current.name || prev.arg !== current.arg;
  if (changed) ROUTES[prev.name][0].leave?.(prev);
  ROUTES[current.name][0].enter?.(current);
  render();
  if (changed) window.scrollTo(0, 0);
}

// One registry of actions: data-action="name" on any element calls actions[name](el).
const actions = {
  'close-sheet': closeSheet,
  go: (el) => go(el.dataset.to),
};
for (const mod of [...Object.values(ROUTES).map(([m]) => m), ...HELPERS]) {
  for (const [k, fn] of Object.entries(mod.actions || {})) {
    if (actions[k]) console.warn(`duplicate action ${k}`);
    actions[k] = fn;
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || (el.tagName === 'INPUT' && el.type !== 'button')) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  Promise.resolve(fn(el, e)).catch((err) => { console.error(err); toast(`⚠ ${err.message}`); });
});

window.addEventListener('hashchange', route);
initSheet();

async function start() {
  await initData();
  healthSync.handleLink();
  for (const [mod] of Object.values(ROUTES)) await mod.init?.();
  current = parseHash(location.hash);
  ROUTES[current.name][0].enter?.(current);
  render();
  stravaView.init(); // checks Strava in the background, re-renders when done
}
// Offline support (skipped on localhost test servers that opt out with ?nosw).
if ('serviceWorker' in navigator && !location.search.includes('nosw')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker not registered', e)));
}

start().catch((err) => {
  console.error(err);
  $('#view').innerHTML = `<p class="empty">Pulse couldn't start: ${err.message}</p>`;
});

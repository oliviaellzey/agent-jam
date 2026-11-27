// Strava connection in the browser: status, connect, sync, disconnect.
// The secret-key part lives in netlify/functions/strava.mjs.
import { store } from '../data.js';
import { esc, openSheet, closeSheet, toast } from '../ui.js';
import { addDays, today } from '../dates.js';
import { mergeStrava } from '../queries.js';
import { render as rerender } from '../app.js';

export const strava = { configured: null, connected: false, athlete: null, syncing: false, notice: null };

export async function loadStatus() {
  try {
    const r = await fetch('/api/strava/status', { cache: 'no-store' });
    if (!r.ok) throw new Error();
    Object.assign(strava, await r.json());
  } catch {
    Object.assign(strava, { configured: false, connected: false, athlete: null });
  }
}

export async function sync({ quiet = false } = {}) {
  if (strava.syncing || !strava.connected) return;
  strava.syncing = true;
  rerender();
  try {
    const lastDate = store.setting('strava_last_activity_date');
    const from = lastDate ? addDays(lastDate, -1) : addDays(today(), -365);
    const after = Math.floor(new Date(`${from}T00:00:00`).getTime() / 1000);
    const r = await fetch(`/api/strava/activities?after=${after}`, { cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { strava.connected = false; throw new Error(data.error || 'Please connect Strava again.'); }
    if (!r.ok) throw new Error(data.error || 'Strava sync failed.');
    const { added, linked } = mergeStrava(store, data.activities || []);
    store.setSetting('strava_last_sync', new Date().toISOString());
    if (!quiet || added || linked) toast(added || linked ? `Strava: ${added} new${linked ? `, ${linked} matched` : ''}` : 'Strava: up to date');
  } catch (e) {
    if (!quiet) strava.notice = { kind: 'err', text: e.message };
  } finally {
    strava.syncing = false;
    rerender();
  }
}

/** Called once at start-up: handle the return from Strava sign-in, then auto-sync. */
export async function init() {
  const q = new URLSearchParams(location.search);
  if (q.get('strava') === 'connected') strava.notice = { kind: 'ok', text: 'Strava connected. Importing your activities…' };
  if (q.get('strava_error')) strava.notice = { kind: 'err', text: q.get('strava_error') };
  if (q.has('strava') || q.has('strava_error')) history.replaceState(null, '', `${location.pathname}${location.hash || '#today'}`);
  await loadStatus();
  rerender(); // show the Connect button / connected card now that we know
  const last = store.setting('strava_last_sync');
  const stale = !last || Date.now() - Date.parse(last) > 30 * 60_000;
  if (strava.connected && (stale || q.get('strava') === 'connected')) {
    sync({ quiet: q.get('strava') !== 'connected' }).then(() => { if (strava.notice?.kind === 'ok') strava.notice = null; });
  }
}

export function noticeHtml() {
  if (strava.notice) {
    return `<div class="notice ${strava.notice.kind}" role="status"><span class="ico" aria-hidden="true">${strava.notice.kind === 'ok' ? '✓' : '!'}</span><span>${esc(strava.notice.text)}</span><button class="act" data-action="strava-dismiss">OK</button></div>`;
  }
  if (strava.configured && !strava.connected) {
    return '<div class="notice"><span class="ico" aria-hidden="true">!</span><span>Connect Strava to import your workouts automatically.</span><button class="act" data-action="strava-connect">Connect</button></div>';
  }
  return '';
}

export function card() {
  if (strava.configured === null) return '';
  if (!strava.configured) return '<div class="card"><h3>Strava</h3><p class="small muted" style="margin:4px 0 0">Not set up on this website yet. See "Connect Strava" in the README.</p></div>';
  if (!strava.connected) return '<div class="card card-row"><div class="grow"><h3>Strava</h3><div class="small muted">Import runs, rides and other activities automatically.</div></div><button class="btn strava" data-action="strava-connect">Connect</button></div>';
  const last = store.setting('strava_last_sync');
  const when = last ? `Last synced ${new Date(last).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not synced yet';
  return `<div class="card card-row"><div class="grow"><h3>Strava <span class="tag strava">Connected</span></h3><div class="small muted">${esc(strava.athlete?.name ? `${strava.athlete.name} · ` : '')}${when}</div></div>
    <button class="btn" data-action="strava-sync" ${strava.syncing ? 'disabled' : ''}>${strava.syncing ? 'Syncing…' : 'Sync'}</button>
    <button class="btn ghost small" data-action="strava-disconnect" aria-label="Disconnect Strava">✕</button></div>`;
}

export const actions = {
  'strava-connect': () => {
    if (!strava.configured) {
      openSheet('Connect Strava', '<p>Strava isn\'t set up on this website yet.</p><p class="small muted">Add your Strava API keys in your hosting settings (see "Connect Strava" in the README), then redeploy.</p><button class="btn block" data-action="close-sheet">OK</button>');
      return;
    }
    location.href = '/api/strava/login';
  },
  'strava-sync': () => sync(),
  'strava-dismiss': () => { strava.notice = null; rerender(); },
  'strava-disconnect': async () => {
    if (!confirm('Disconnect Strava? Workouts already imported are kept.')) return;
    await fetch('/api/strava/logout', { method: 'POST' }).catch(() => {});
    strava.connected = false;
    closeSheet(); toast('Strava disconnected'); rerender();
  },
};

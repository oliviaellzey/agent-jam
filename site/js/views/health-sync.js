// Apple Health sync through an iPhone Shortcut: steps, resting heart rate and HRV.
// The Shortcut opens /#health?steps=…&rhr=…&hrv=… and Pulse saves them to today's
// Recover entry. The numbers travel in the link on your phone; no server is involved.
import { store } from '../data.js';
import { esc, openSheet, toast, $ } from '../ui.js';
import { today } from '../dates.js';
import { parseHealthLink } from '../health.js';
import { render as rerender } from '../app.js';

let notice = null; // { kind, text, undo?: { id, before } | { created } }

export const linkBase = () => `${location.origin}/#health?steps=`;

/** If the page was opened by the Shortcut, save the values. Returns true when handled. */
export function handleLink() {
  if (!location.hash.startsWith('#health?')) return false;
  const query = location.hash.slice('#health?'.length);
  history.replaceState(null, '', `${location.pathname}${location.search}#today`);
  const { fields, skipped } = parseHealthLink(query);
  if (!Object.keys(fields).length) {
    notice = { kind: 'err', text: `Apple Health: no readable numbers came through${skipped.length ? ` (${skipped.join(', ')} looked wrong)` : ''}. Check the Shortcut's link step.` };
    return true;
  }
  const t = today();
  const existing = store.t.recovery_logs.find((r) => r.date === t);
  const before = existing ? { steps: existing.steps, resting_hr: existing.resting_hr, hrv_ms: existing.hrv_ms } : null;
  const row = store.upsertByDate('recovery_logs', t, fields);
  store.setSetting('health_last_sync', { at: new Date().toISOString(), fields });
  const parts = [];
  if (fields.steps != null) parts.push(`${fields.steps.toLocaleString()} steps`);
  if (fields.resting_hr != null) parts.push(`resting HR ${fields.resting_hr}`);
  if (fields.hrv_ms != null) parts.push(`HRV ${fields.hrv_ms} ms`);
  notice = {
    kind: 'ok',
    text: `Apple Health: ${parts.join(' · ')}${skipped.length ? ` (skipped ${skipped.join(', ')})` : ''}`,
    undo: before ? { id: row.id, before } : { created: row.id },
  };
  return true;
}

export function noticeHtml() {
  if (!notice) return '';
  return `<div class="notice ${notice.kind}" role="status"><span class="ico" aria-hidden="true">${notice.kind === 'ok' ? '✓' : '!'}</span><span>${esc(notice.text)}</span>
    ${notice.undo ? '<button class="act" data-action="health-undo">Undo</button>' : ''}<button class="act" data-action="health-dismiss">OK</button></div>`;
}

export function card() {
  const last = store.setting('health_last_sync');
  const when = last ? new Date(last.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null;
  return `<div class="card card-row"><div class="grow"><h3>Apple Health</h3><div class="small muted">${when ? `Last sync ${esc(when)}` : 'Send steps, resting heart rate and HRV from your iPhone with a Shortcut.'}</div></div>
    <button class="btn${when ? '' : ' primary'}" data-action="health-setup">${when ? 'Steps' : 'Set up'}</button></div>`;
}

function setupSheet() {
  const step = (n, title, body) => `<li class="step"><span class="n">${n}</span><div><b>${title}</b>${body}</div></li>`;
  const pill = (t) => `<span class="pill">${t}</span>`;
  openSheet('Apple Health sync', `
    <p class="small muted" style="margin-top:0">Build this once on your iPhone in Apple's <b>Shortcuts</b> app. Keep this page open to copy the link in step 6. It sends today's steps, your latest resting heart rate and HRV to Pulse. Running it again just updates today's numbers.</p>
    <h3 class="sub-h">Build the Shortcut</h3>
    <ol class="steps">
      ${step(1, 'New Shortcut', `<p>Open <b>Shortcuts</b> → <b>+</b>. Name it ${pill('Send to Pulse')}.</p>`)}
      ${step(2, 'Today\'s steps', `<p>Add ${pill('Find Health Samples')}. Set <b>Type</b> to ${pill('Steps')}, then <b>Add Filter</b>: ${pill('Start Date')} ${pill('is today')}. Allow Health access when asked.</p>`)}
      ${step(3, 'Add them up (optional)', `<p>Easiest: in step 2, tap <b>Show More</b> and set <b>Group By</b> to ${pill('Day')}, so it returns today's total.</p><p class="muted">Or add ${pill('Calculate Statistics')} set to ${pill('Sum')} (search "Statistics"; it's under Scripting → Math). If you find neither, skip this step: Pulse adds up the step counts itself.</p>`)}
      ${step(4, 'Resting heart rate', `<p>Add another ${pill('Find Health Samples')}. <b>Type</b>: ${pill('Resting Heart Rate')}. Sort by ${pill('Start Date')}, order ${pill('Latest First')}, <b>Limit</b> on, ${pill('1')}.</p>`)}
      ${step(5, 'HRV', `<p>Add one more ${pill('Find Health Samples')}. <b>Type</b>: ${pill('Heart Rate Variability')}, with the same sort, order and limit of 1.</p>`)}
      ${step(6, 'The link to Pulse', `<p>Add ${pill('Text')}. Paste this first:</p>
        <div class="copy-box"><code id="health-link">${esc(linkBase())}</code><button type="button" class="btn small" data-action="health-copy">Copy</button></div>
        <p>Right after it, insert the steps result (from step 3, or from step 2 if you skipped step 3). Type ${pill('&amp;rhr=')} and insert the result of step 4, then type ${pill('&amp;hrv=')} and insert the result of step 5. No spaces anywhere.</p>
        <p class="muted">To insert a result: tap where it goes, then tap <b>Select Variable</b> and tap that step's output. For steps 4 and 5, tap the inserted variable and choose <b>Value</b> so only the number goes in.</p>`)}
      ${step(7, 'Open it', `<p>Add ${pill('Open URLs')}, then tap <b>Done</b>.</p>`)}
    </ol>
    <h3 class="sub-h">Try it, then automate it</h3>
    <ol class="steps">
      ${step(8, 'Run it once', `<p>Tap the shortcut. Pulse opens and shows <b>"Apple Health: … steps · resting HR … · HRV …"</b> on Today. If something looks wrong, tap <b>Undo</b>.</p>`)}
      ${step(9, 'Every evening', `<p>In Shortcuts → <b>Automation</b> → <b>+</b> → <b>Time of Day</b>, choose ${pill('9:30 PM')}, <b>Daily</b>, <b>Run Immediately</b>, then pick <b>Send to Pulse</b>. Evening catches most of the day's steps. Tap the shortcut any time for an update.</p>`)}
    </ol>
    <p class="small muted">Menus vary a little between iOS versions. If a number doesn't come through, Pulse says which one.</p>
    <button type="button" class="btn block" data-action="close-sheet">Done</button>`);
}

export const actions = {
  'health-setup': setupSheet,
  'health-copy': async () => {
    try { await navigator.clipboard.writeText(linkBase()); toast('Link copied'); } catch {
      const r = document.createRange(); r.selectNodeContents($('#health-link'));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      toast('Press and hold to copy');
    }
  },
  'health-dismiss': () => { notice = null; rerender(); },
  'health-undo': () => {
    const u = notice?.undo;
    if (!u) return;
    if (u.created) store.remove('recovery_logs', u.created); else store.update('recovery_logs', u.id, u.before);
    notice = null;
    toast('Undone');
    rerender();
  },
};

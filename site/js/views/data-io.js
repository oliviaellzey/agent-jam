// Settings → Your data: JSON backup and restore, CSV exports, sample data, delete all.
import { store } from '../data.js';
import { toast, download, openSheet, closeSheet } from '../ui.js';
import { today } from '../dates.js';
import { buildCsvs } from '../io.js';
import { loadDemoData } from '../demo.js';
import { render as rerender } from '../app.js';

const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function exportPanel() {
  const n = store.t.workouts.length;
  return `<h2 class="section-title">Install on your phone</h2>
  <div class="card small">
    ${installed() ? '<p style="margin:0">✓ You\'re using the installed app.</p>' : `<p style="margin-top:0"><b>iPhone:</b> in Safari, tap <b>Share</b> → <b>Add to Home Screen</b>. <b>Android:</b> Chrome menu → <b>Install app</b>. Pulse then opens full screen and works offline.</p>`}
    <p class="muted" style="margin-bottom:0">On iPhone, the home-screen app keeps its own copy of your data, separate from Safari. To move what you've logged, tap <b>Export backup</b> in Safari, then <b>Import backup</b> in the installed app. Installed apps are also protected from Safari clearing site data after weeks of not visiting.</p>
  </div>
  <h2 class="section-title">Your data</h2>
  <div class="card">
    <p class="small muted" style="margin-top:0">Everything is stored on this device only (${n} workout${n === 1 ? '' : 's'}). Export a backup now and then, and to move to another phone or browser.</p>
    <div class="btn-row" style="margin-top:0">
      <button class="btn primary" data-action="data-export-json">Export backup (JSON)</button>
      <button class="btn" data-action="data-export-csv">Export CSV</button>
    </div>
    <label class="btn block" style="margin-top:8px;cursor:pointer">Import backup (JSON)<input type="file" accept="application/json,.json" data-import-file hidden></label>
    ${n ? '' : '<button class="btn block ghost" data-action="data-demo" style="margin-top:8px">Load sample data to try Pulse</button>'}
    <button class="btn danger block" data-action="data-reset" style="margin-top:8px">Delete all my data</button>
  </div>`;
}

function onImportChange(e) {
  if (!e.target.matches('[data-import-file]')) return;
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  file.text().then(async (text) => {
    let dump;
    try { dump = JSON.parse(text); } catch { toast('That file isn\'t valid JSON'); return; }
    const counts = dump?.tables ? `${dump.tables.workouts?.length ?? 0} workouts` : '';
    if (!confirm(`Replace everything on this device with this backup${counts ? ` (${counts})` : ''}?`)) return;
    try {
      await store.restore(dump);
      toast('Backup restored');
      rerender();
    } catch (err) {
      toast(`Import failed: ${err.message}`);
    }
  });
}
document.addEventListener('change', onImportChange);

export const dataActions = {
  'data-export-json': () => {
    download(`pulse-backup-${today()}.json`, JSON.stringify(store.dump(), null, 1), 'application/json');
    toast('Backup downloaded');
  },
  'data-export-csv': () => {
    const files = buildCsvs(store);
    openSheet('Export CSV', `<p class="small muted" style="margin-top:0">One spreadsheet per kind of data. Tap each to download.</p>
      <ul class="list">${Object.keys(files).map((f) => `<li><button class="item" data-action="data-csv-one" data-file="${f}"><span class="grow"><div class="title">${f.replace('pulse-', '').replace('.csv', '').replace('-', ' ')}</div><div class="sub">${f}</div></span><span class="tag">Download</span></button></li>`).join('')}</ul>`);
  },
  'data-csv-one': (el) => {
    const files = buildCsvs(store);
    download(el.dataset.file, files[el.dataset.file], 'text/csv');
  },
  'data-demo': async () => {
    if (!confirm('Fill Pulse with 16 weeks of sample data? You can delete it later with "Delete all my data".')) return;
    loadDemoData(store, { weeks: 16 });
    await store.flush();
    toast('Sample data loaded');
    rerender();
  },
  'data-reset': async () => {
    if (!confirm('Delete everything you\'ve logged on this device? This cannot be undone. Export a backup first if you might want it.')) return;
    await store.clearAll();
    const { seedAll } = await import('../seed.js');
    seedAll(store);
    closeSheet();
    toast('All data deleted');
    rerender();
  },
};

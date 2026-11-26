// Data panel on the Settings page. Export and import arrive in milestone 10.
import { store } from '../data.js';
import { toast } from '../ui.js';
import { render as rerender } from '../app.js';

export function exportPanel() {
  return `<h2 class="section-title">Your data</h2>
  <div class="card"><p class="small muted" style="margin-top:0">Everything is stored on this device only.</p>
    <button class="btn danger block" data-action="data-reset">Delete all my data</button></div>`;
}

export const dataActions = {
  'data-reset': async () => {
    if (!confirm('Delete everything you\'ve logged on this device? This cannot be undone.')) return;
    await store.clearAll();
    toast('All data deleted');
    rerender();
  },
};

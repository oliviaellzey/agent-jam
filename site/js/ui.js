// Small shared UI helpers: escaping, formatting, toasts, the bottom sheet.

export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plural = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
export const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const fmtDate = (d, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, opts);
export const fmtShort = (d) => fmtDate(d, { day: 'numeric', month: 'short' });
export const fmtH = (h) => (h == null ? '—' : `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`);
export const num = (v) => (v === '' || v == null ? null : Number(v));
export const round1 = (x) => Math.round(x * 10) / 10;

/** Progress bar with an accessible label. */
export function bar(value, max, color, label) {
  const p = pct(value, max);
  return `<div class="bar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(label)}"><i style="width:${p}%${color ? `;background:${color}` : ''}"></i></div>`;
}

/** Delta chip: "▲ 12%" / "▼ 3" with words for screen readers, never colour alone. */
export function delta(cur, prev, { unit = '', better = 'up', asPct = false } = {}) {
  if (prev == null || cur == null) return '';
  const d = cur - prev;
  if (Math.abs(d) < 1e-9) return '<span class="delta flat">= same as last week</span>';
  const up = d > 0;
  const good = better === 'none' ? null : (up === (better === 'up'));
  const shown = asPct && prev ? `${Math.round(Math.abs(d / prev) * 100)}%` : `${round1(Math.abs(d))}${unit}`;
  return `<span class="delta ${good == null ? '' : good ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${shown}<span class="sr-only"> ${up ? 'more' : 'less'} than last week</span></span>`;
}

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

// ---- bottom sheet ----
let sheetForms = {};
export function openSheet(title, html, forms = {}) {
  const sheet = $('#sheet');
  $('#sheet-title').textContent = title;
  $('#sheet-body').innerHTML = html;
  sheetForms = forms;
  if (!sheet.open) sheet.showModal();
  $('.sheet-inner').scrollTop = 0;
  $('[data-action=close-sheet]', sheet).focus();
}
export const closeSheet = () => { const s = $('#sheet'); if (s.open) s.close(); };

export function initSheet() {
  const sheet = $('#sheet');
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  sheet.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form || !sheetForms[form.dataset.form]) return;
    e.preventDefault();
    let err;
    try { err = sheetForms[form.dataset.form](Object.fromEntries(new FormData(form)), form); } catch (ex) { err = ex.message; }
    if (typeof err === 'string') { const box = form.querySelector('.form-error'); if (box) box.textContent = err; return; }
    closeSheet();
  });
}

/** Download text as a file. */
export function download(name, text, type) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

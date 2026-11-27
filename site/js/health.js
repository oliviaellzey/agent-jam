// Apple Health → Pulse via an iPhone Shortcut (pure parsing; no screen code).
// The Shortcut opens a link like:
//   https://your-site/#health?steps=8,432&rhr=55 count/min&hrv=48.2 ms
// iOS formats numbers differently by version and region, so parsing is forgiving.

/** First number in a string: "8,432" → 8432, "55 count/min" → 55, "48,2 ms" → 48.2 */
export function firstNumber(raw) {
  if (raw == null) return null;
  const m = String(raw).replace(/ /g, ' ').match(/-?\d[\d.,' ]*/);
  if (!m) return null;
  let s = m[0].replace(/[' ]/g, '');
  // "8,432", "12.345", "1,234,567": groups of three digits are thousands separators.
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.'); // "48,2" → 48.2
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const FIELDS = {
  steps: { key: 'steps', min: 0, max: 200000, round: 0, label: 'steps' },
  rhr: { key: 'resting_hr', min: 25, max: 200, round: 0, label: 'resting HR' },
  hrv: { key: 'hrv_ms', min: 1, max: 300, round: 1, label: 'HRV' },
};

/**
 * Read the link's values. Returns { fields: { steps?, resting_hr?, hrv_ms? }, skipped: [names] }.
 * Missing or empty values are ignored; out-of-range ones are reported in `skipped`.
 */
export function parseHealthLink(query) {
  const params = query instanceof URLSearchParams ? query : new URLSearchParams(query);
  const fields = {};
  const skipped = [];
  for (const [param, f] of Object.entries(FIELDS)) {
    if (!params.has(param) || params.get(param).trim() === '') continue;
    let n = firstNumber(params.get(param));
    // Steps can arrive as a list of samples, one per line (no adding-up step in the
    // Shortcut): add them together. Heart values always use the single latest reading.
    if (param === 'steps') {
      const parts = params.get(param).split(/[\r\n;]+/).map(firstNumber).filter((x) => x != null);
      if (parts.length > 1) n = parts.reduce((a, b) => a + b, 0);
    }
    if (n == null || n < f.min || n > f.max) { skipped.push(f.label); continue; }
    fields[f.key] = f.round ? Math.round(n * 10 ** f.round) / 10 ** f.round : Math.round(n);
  }
  return { fields, skipped };
}

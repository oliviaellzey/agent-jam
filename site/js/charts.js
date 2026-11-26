// Small SVG charts drawn at their real width (so text stays readable on phones).
// Line charts (one or more series over dates), bar charts, and sparklines.
// Every chart has an accessible label, a tap/hover readout and a "Show as table" view.
import { esc, fmtShort } from './ui.js';

const PAD = { top: 24, right: 12, bottom: 26, left: 44 };
const DAY = 86_400_000;
const t = (d) => Date.parse(`${d}T00:00:00Z`);

function niceStep(span) {
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}
function niceRange(min, max, zero) {
  if (zero) min = Math.min(0, min);
  if (min === max) { min -= 1; max += 1; }
  const step = niceStep(max - min);
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step, step];
}
const fmtTick = (v) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v * 10) / 10));

function table(rows, headers) {
  return `<details class="chart-table"><summary>Show as table</summary><table class="data"><thead><tr>${headers.map((h, i) => `<th${i ? ' class="num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${esc(c ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
}

/**
 * Line chart. cfg: { series: [{ name, color, kind: 'line'|'dots', points: [{ x: 'YYYY-MM-DD', y }] }],
 *   unit, fmtY(y) → string, zero (include 0 on the y axis), target: { y, label }, height, from, to, label }
 */
export function lineChart(container, cfg) {
  const all = cfg.series.flatMap((s) => s.points);
  if (!all.length) { container.innerHTML = `<p class="empty small">${esc(cfg.empty || 'Nothing to chart yet.')}</p>`; return; }
  const fmtY = cfg.fmtY || ((y) => `${Math.round(y * 10) / 10}${cfg.unit ? ` ${cfg.unit}` : ''}`);
  const height = cfg.height || 200;
  const draw = () => {
    const W = Math.max(260, Math.round(container.clientWidth || 340));
    const iw = W - PAD.left - PAD.right;
    const ih = height - PAD.top - PAD.bottom;
    const xs = all.map((p) => t(p.x));
    const x0 = cfg.from ? t(cfg.from) : Math.min(...xs);
    const x1 = cfg.to ? t(cfg.to) : Math.max(...xs);
    const ys = all.map((p) => p.y).concat(cfg.target ? [cfg.target.y] : []);
    const [lo, hi, step] = niceRange(Math.min(...ys), Math.max(...ys), cfg.zero);
    const X = (d) => PAD.left + (x1 === x0 ? iw / 2 : ((t(d) - x0) / (x1 - x0)) * iw);
    const Y = (v) => PAD.top + ih - ((v - lo) / (hi - lo)) * ih;
    const ticks = [];
    for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(v);
    const spanDays = (x1 - x0) / DAY;
    const xTicks = [x0, x0 + (x1 - x0) / 2, x1].map((v) => new Date(v).toISOString().slice(0, 10));
    const legend = cfg.series.length > 1;
    const paths = cfg.series.map((s) => {
      const pts = [...s.points].sort((a, b) => a.x.localeCompare(b.x));
      if (s.kind === 'dots') return pts.map((p) => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${pts.length > 60 ? 2.5 : 3.5}" fill="${s.color}" opacity=".55"/>`).join('');
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
      const dots = s.markers !== false && pts.length <= 40 ? pts.map((p) => `<circle class="pt" cx="${X(p.x)}" cy="${Y(p.y)}" r="4" fill="${s.color}"/>`).join('') : '';
      const last = pts.at(-1);
      const label = legend && s.label !== false ? `<text x="${Math.min(X(last.x) + 6, W - 4)}" y="${Y(last.y) - 8}" text-anchor="${X(last.x) > W - 60 ? 'end' : 'start'}" class="direct">${esc(s.short || s.name)}</text>` : '';
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}${label}`;
    }).join('');
    container.innerHTML = `
      ${legend ? `<div class="legend">${cfg.series.map((s) => `<span><i style="background:${s.color}${s.kind === 'dots' ? ';border-radius:50%;width:8px;height:8px' : ''}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}
      <div class="chart-box">
      <svg width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(cfg.label || 'Chart')}">
        <g class="axis">${ticks.map((v) => `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${PAD.left - 6}" y="${Y(v) + 4}" text-anchor="end">${fmtTick(v)}</text>`).join('')}
          ${cfg.unit ? `<text x="${PAD.left - 6}" y="11" text-anchor="end" class="unit">${esc(cfg.unit)}</text>` : ''}
          ${xTicks.map((d, i) => `<text x="${X(d)}" y="${height - 8}" text-anchor="${['start', 'middle', 'end'][i]}">${spanDays > 300 ? new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : fmtShort(d)}</text>`).join('')}
        </g>
        ${cfg.target ? `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${Y(cfg.target.y)}" y2="${Y(cfg.target.y)}" class="target"/><text x="${W - PAD.right}" y="${Y(cfg.target.y) - 5}" text-anchor="end" class="direct">${esc(cfg.target.label)}</text>` : ''}
        ${paths}
        <line class="cross" y1="${PAD.top}" y2="${PAD.top + ih}" x1="-10" x2="-10"/>
        <rect class="hit" x="${PAD.left}" y="${PAD.top}" width="${iw}" height="${ih}" fill="transparent"/>
      </svg>
      <div class="tip" hidden></div></div>
      ${table(dateRows(cfg.series, fmtY), ['Date', ...cfg.series.map((s) => s.name)])}`;
    // readout on hover / tap: nearest date
    const svg = container.querySelector('svg');
    const tip = container.querySelector('.tip');
    const cross = container.querySelector('.cross');
    const dates = [...new Set(all.map((p) => p.x))].sort();
    const show = (clientX) => {
      const r = svg.getBoundingClientRect();
      const px = clientX - r.left;
      let best = dates[0];
      for (const d of dates) if (Math.abs(X(d) - px) < Math.abs(X(best) - px)) best = d;
      const vals = cfg.series.map((s) => [s, s.points.find((p) => p.x === best)]).filter(([, p]) => p);
      cross.setAttribute('x1', X(best)); cross.setAttribute('x2', X(best));
      tip.innerHTML = `<b>${fmtShort(best)}</b>${vals.map(([s, p]) => `<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${esc(fmtY(p.y))}</b></div>`).join('')}`;
      tip.hidden = false;
      const left = Math.min(Math.max(X(best), 70), W - 70);
      tip.style.left = `${left}px`;
    };
    svg.addEventListener('pointermove', (e) => show(e.clientX));
    svg.addEventListener('pointerdown', (e) => show(e.clientX));
    svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('x1', -10); cross.setAttribute('x2', -10); });
  };
  draw();
  observe(container, draw);
}

function dateRows(series, fmtY) {
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort().reverse();
  return dates.map((d) => [fmtShort(d), ...series.map((s) => { const p = s.points.find((q) => q.x === d); return p ? fmtY(p.y) : '—'; })]);
}

/** Bar chart over labelled buckets. cfg: { bars: [{ x, label, y }], color, unit, fmtY, height, label } */
export function barChart(container, cfg) {
  const bars = cfg.bars;
  if (!bars.length || bars.every((b) => !b.y)) { container.innerHTML = `<p class="empty small">${esc(cfg.empty || 'Nothing to chart yet.')}</p>`; return; }
  const fmtY = cfg.fmtY || ((y) => String(Math.round(y)));
  const height = cfg.height || 180;
  const draw = () => {
    const W = Math.max(260, Math.round(container.clientWidth || 340));
    const iw = W - PAD.left - PAD.right;
    const ih = height - PAD.top - PAD.bottom;
    const [, hi, step] = niceRange(0, Math.max(...bars.map((b) => b.y)), true);
    const Y = (v) => PAD.top + ih - (v / hi) * ih;
    const band = iw / bars.length;
    const bw = Math.max(3, Math.min(28, band - 3));
    const ticks = [];
    for (let v = 0; v <= hi + step / 1000; v += step) ticks.push(v);
    const every = Math.ceil(bars.length / Math.max(2, Math.floor(iw / 56)));
    container.innerHTML = `<div class="chart-box"><svg width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(cfg.label || 'Bar chart')}">
      <g class="axis">${ticks.map((v) => `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${PAD.left - 6}" y="${Y(v) + 4}" text-anchor="end">${fmtTick(v)}</text>`).join('')}
        ${cfg.unit ? `<text x="${PAD.left - 6}" y="11" text-anchor="end" class="unit">${esc(cfg.unit)}</text>` : ''}
        ${bars.map((b, i) => (i % every === 0 ? `<text x="${PAD.left + band * i + band / 2}" y="${height - 8}" text-anchor="middle">${esc(b.label)}</text>` : '')).join('')}</g>
      ${bars.map((b, i) => {
        const h = Math.max(0, (b.y / hi) * ih);
        const x = PAD.left + band * i + (band - bw) / 2;
        const r = Math.min(4, h, bw / 2);
        const yb = PAD.top + ih;
        const path = h > 0 ? `M${x},${yb}V${yb - h + r}Q${x},${yb - h} ${x + r},${yb - h}H${x + bw - r}Q${x + bw},${yb - h} ${x + bw},${yb - h + r}V${yb}Z` : '';
        return `<g class="bar-g" data-i="${i}">${path ? `<path d="${path}" fill="${b.color || cfg.color}"/>` : ''}<rect x="${PAD.left + band * i}" y="${PAD.top}" width="${band}" height="${ih}" fill="transparent"/></g>`;
      }).join('')}
      <line x1="${PAD.left}" x2="${W - PAD.right}" y1="${PAD.top + ih}" y2="${PAD.top + ih}" class="base"/>
    </svg><div class="tip" hidden></div></div>
    ${table(bars.map((b) => [b.full || b.label, fmtY(b.y)]), [cfg.xName || 'Week', cfg.yName || 'Value'])}`;
    const tip = container.querySelector('.tip');
    container.querySelectorAll('.bar-g').forEach((g) => {
      const on = () => {
        const b = bars[+g.dataset.i];
        container.querySelectorAll('.bar-g').forEach((o) => o.classList.toggle('dim', o !== g));
        tip.innerHTML = `<b>${esc(b.full || b.label)}</b><div>${esc(fmtY(b.y))}</div>`;
        tip.hidden = false;
        tip.style.left = `${Math.min(Math.max(PAD.left + band * +g.dataset.i + band / 2, 60), W - 60)}px`;
      };
      g.addEventListener('pointerenter', on);
      g.addEventListener('pointerdown', on);
    });
    container.querySelector('svg').addEventListener('pointerleave', () => { tip.hidden = true; container.querySelectorAll('.bar-g').forEach((o) => o.classList.remove('dim')); });
  };
  draw();
  observe(container, draw);
}

/** Tiny trend line for stat cards (decorative; the number beside it carries the meaning). */
export function sparkline(values, color, w = 96, h = 28) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return '';
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((y - lo) / (hi - lo || 1)) * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

const observers = new WeakMap();
function observe(el, draw) {
  observers.get(el)?.disconnect();
  let lastW = el.clientWidth;
  const ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - lastW) > 4) { lastW = el.clientWidth; draw(); } });
  ro.observe(el);
  observers.set(el, ro);
}

/** Metric colours: the same colour for a metric everywhere in the app. */
export const COLORS = {
  weight: 'var(--c-weight)', weightRaw: 'var(--muted-series)', waist: 'var(--c-waist)', volume: 'var(--green)',
  e1rm: 'var(--green)', best: 'var(--c-weight)', sleep: 'var(--sleep)', rhr: 'var(--c-rhr)', hrv: 'var(--c-hrv)', feel: 'var(--c-feel)',
};

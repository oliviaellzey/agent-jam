import { useEffect, useId, useState } from 'react';
import { FAIR } from '../lib/config.ts';
import {
  appliedChips,
  facetOptions,
  matches,
  recentYearFloor,
  yearBounds,
  type FacetOption,
  type FilterState,
  type KelloggFilter,
} from '../lib/filters.ts';
import type { Company } from '../lib/types.ts';
import { Icon } from './Icon.tsx';

export type GroupKey = 'loc' | 'role' | 'stage' | 'focus' | 'fund' | 'year' | 'kellogg';

export const GROUPS: { key: GroupKey; title: string; icon: string }[] = [
  { key: 'loc', title: 'Location', icon: 'pin' },
  { key: 'role', title: 'Roles hiring', icon: 'briefcase' },
  { key: 'stage', title: 'Stage', icon: 'sparkles' },
  { key: 'focus', title: 'Focus area', icon: 'grid' },
  { key: 'fund', title: 'Funding raised', icon: 'coin' },
  { key: 'year', title: 'Year founded', icon: 'calendar' },
  { key: 'kellogg', title: 'Kellogg founder', icon: 'graduation' },
];

export function chipsFor(group: GroupKey, f: FilterState) {
  return appliedChips(f).filter((c) => c.key === group || c.key.startsWith(`${group}:`));
}

interface Props {
  group: GroupKey;
  state: FilterState;
  onChange: (next: FilterState) => void;
  companies: Company[];
}

export function GroupControls({ group, state, onChange, companies }: Props) {
  if (group === 'year') return <YearRange state={state} onChange={onChange} companies={companies} />;
  if (group === 'kellogg') return <KelloggToggle value={state.kellogg} onChange={(kellogg) => onChange({ ...state, kellogg })} companies={companies} state={state} />;
  const options = facetOptions(companies, state)[group];
  const selected = state[group];
  const toggle = (v: string) => onChange({ ...state, [group]: selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v] });
  if (group === 'focus') return <TagPicker options={options} selected={selected} onToggle={toggle} />;
  return <CheckboxList options={options} selected={selected} onToggle={toggle} />;
}

function CheckboxList({ options, selected, onToggle }: { options: FacetOption[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <ul className="flex flex-col">
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <li key={o.value}>
            <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 ${o.count === 0 && !on ? 'opacity-50' : ''} hover:bg-surface-2`}>
              <input type="checkbox" checked={on} onChange={() => onToggle(o.value)} className="h-5 w-5 shrink-0 accent-[var(--brand)]" />
              <span className="flex-1 text-[15px]">{o.label}</span>
              <span className="tabular text-sm text-muted">{o.count}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function TagPicker({ options, selected, onToggle }: { options: FacetOption[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 py-1">
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(o.value)}
            className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
              on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink hover:border-brand'
            } ${o.count === 0 && !on ? 'opacity-50' : ''}`}
          >
            {on && <Icon name="check" size={14} className="mr-1 inline" />}
            {o.label} <span className="tabular opacity-70">{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}

function YearRange({ state, onChange, companies }: Omit<Props, 'group'>) {
  const [lo, hi] = yearBounds(companies);
  const id = useId();
  const curMin = Math.max(lo, Math.min(state.yearMin ?? lo, hi));
  const curMax = Math.min(hi, Math.max(state.yearMax ?? hi, lo));
  const [vals, setVals] = useState([curMin, curMax]);
  useEffect(() => {
    setVals([curMin, curMax]);
  }, [curMin, curMax]);
  const pct = (v: number) => (hi === lo ? 0 : ((v - lo) / (hi - lo)) * 100);
  const commit = (a: number, b: number) => onChange({ ...state, yearMin: a <= lo ? null : a, yearMax: b >= hi ? null : b });
  const recent = recentYearFloor();
  const recentOn = state.yearMin === recent && state.yearMax == null;
  return (
    <div className="flex flex-col gap-3 px-1 py-1">
      <div className="flex items-center justify-between text-sm font-semibold">
        <output htmlFor={`${id}-a`} className="tabular rounded-lg bg-surface-2 px-3 py-1.5">{vals[0]}</output>
        <span className="text-muted">to</span>
        <output htmlFor={`${id}-b`} className="tabular rounded-lg bg-surface-2 px-3 py-1.5">{vals[1]}</output>
      </div>
      <div className="dual-range">
        <div className="track" />
        <div className="fill" style={{ left: `${pct(vals[0])}%`, right: `${100 - pct(vals[1])}%` }} />
        <input
          id={`${id}-a`}
          type="range"
          min={lo}
          max={hi}
          value={vals[0]}
          aria-label="Founded from year"
          onChange={(e) => setVals([Math.min(+e.target.value, vals[1]), vals[1]])}
          onPointerUp={() => commit(vals[0], vals[1])}
          onKeyUp={() => commit(vals[0], vals[1])}
          onBlur={() => commit(vals[0], vals[1])}
        />
        <input
          id={`${id}-b`}
          type="range"
          min={lo}
          max={hi}
          value={vals[1]}
          aria-label="Founded up to year"
          onChange={(e) => setVals([vals[0], Math.max(+e.target.value, vals[0])])}
          onPointerUp={() => commit(vals[0], vals[1])}
          onKeyUp={() => commit(vals[0], vals[1])}
          onBlur={() => commit(vals[0], vals[1])}
        />
      </div>
      <button
        type="button"
        aria-pressed={recentOn}
        onClick={() => onChange({ ...state, yearMin: recentOn ? null : recent, yearMax: null })}
        className={`min-h-10 self-start rounded-full border px-4 text-sm font-semibold ${recentOn ? 'border-brand bg-brand text-on-brand' : 'border-line hover:border-brand'}`}
      >
        Last 3 years ({recent}–{FAIR.year})
      </button>
    </div>
  );
}

function KelloggToggle({ value, onChange, companies, state }: { value: KelloggFilter; onChange: (v: KelloggFilter) => void; companies: Company[]; state: FilterState }) {
  const count = (v: KelloggFilter) => companies.filter((c) => matches(c, { ...state, kellogg: v })).length;
  return (
    <div role="radiogroup" aria-label="Kellogg alum founder" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
      {(['any', 'yes', 'no'] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`min-h-11 rounded-xl text-sm font-semibold ${value === v ? 'bg-surface text-brand-ink shadow-card' : 'text-muted'}`}
        >
          {v === 'any' ? 'Any' : v === 'yes' ? 'Yes' : 'No'} <span className="tabular text-xs opacity-70">{count(v)}</span>
        </button>
      ))}
    </div>
  );
}

/** Desktop: collapsible left sidebar of filter groups. */
export function FilterSidebar({ state, onChange, companies }: Omit<Props, 'group'>) {
  const [closed, setClosed] = useState<Set<GroupKey>>(new Set(['fund', 'year', 'kellogg']));
  const total = appliedChips(state).filter((c) => c.key !== 'q').length;
  return (
    <aside aria-label="Filters" className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] w-72 shrink-0 overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-3 shadow-card lg:block">
      <div className="flex items-center justify-between px-2 pt-1 pb-2">
        <h2 className="text-base font-extrabold">Custom filter</h2>
        {total > 0 && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-ink">{total} applied</span>}
      </div>
      {GROUPS.map((g) => {
        const isClosed = closed.has(g.key);
        const n = chipsFor(g.key, state).length;
        return (
          <section key={g.key} className="border-t border-line py-1">
            <h3>
              <button
                type="button"
                aria-expanded={!isClosed}
                onClick={() => setClosed((s) => { const x = new Set(s); if (x.has(g.key)) x.delete(g.key); else x.add(g.key); return x; })}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm font-bold hover:bg-surface-2"
              >
                <Icon name={g.icon} size={17} className="text-brand-ink" />
                <span className="flex-1">{g.title}</span>
                {n > 0 && <span className="tabular rounded-full bg-brand px-2 text-xs leading-5 text-on-brand">{n}</span>}
                <Icon name="chevronDown" size={16} className={`text-muted transition-transform ${isClosed ? '-rotate-90' : ''}`} />
              </button>
            </h3>
            {!isClosed && (
              <div className="pb-2">
                <GroupControls group={g.key} state={state} onChange={onChange} companies={companies} />
              </div>
            )}
          </section>
        );
      })}
    </aside>
  );
}

/** Phone: full-screen sheet. Category tiles on the left, values on the right, live count on Apply. */
export function FilterSheet({ initial, companies, onApply, onClose }: { initial: FilterState; companies: Company[]; onApply: (f: FilterState) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [group, setGroup] = useState<GroupKey | null>(null);
  const count = companies.filter((c) => matches(c, draft)).length;
  const applied = appliedChips(draft).filter((c) => c.key !== 'q').length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const current = GROUPS.find((g) => g.key === group);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="filter-title" className="sheet-in fixed inset-0 z-[55] flex flex-col bg-bg">
      <div className="flex h-16 items-center gap-3 border-b border-line bg-surface px-4">
        <button type="button" onClick={onClose} aria-label="Close filters" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
          <Icon name="x" size={22} />
        </button>
        <h2 id="filter-title" className="text-lg font-extrabold">Filters</h2>
        {applied > 0 && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-ink">{applied} applied</span>}
        <button
          type="button"
          onClick={() => setDraft({ ...draft, loc: [], role: [], stage: [], focus: [], fund: [], yearMin: null, yearMax: null, kellogg: 'any' })}
          className="ml-auto min-h-11 px-2 text-sm font-semibold text-brand-ink"
        >
          Clear all
        </button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,44%)_minmax(0,1fr)]">
        <ul className="min-h-0 overflow-y-auto border-r border-line bg-surface p-2" aria-label="Filter categories">
          {GROUPS.map((g) => {
            const chips = chipsFor(g.key, draft);
            const active = g.key === group;
            return (
              <li key={g.key} className="mb-2">
                <div className={`rounded-2xl border p-2.5 ${active ? 'border-brand bg-brand-soft' : 'border-line'}`}>
                  <button type="button" onClick={() => setGroup(g.key)} aria-current={active} className="flex min-h-9 w-full items-center gap-2 text-left text-sm font-bold">
                    <Icon name={g.icon} size={16} className="text-brand-ink" />
                    <span className="flex-1 leading-tight">{g.title}</span>
                    <Icon name="chevronRight" size={16} className="text-muted" />
                  </button>
                  {chips.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {chips.map((c) => (
                        <span key={c.key} className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-[var(--tint-lavender)] py-0.5 pr-0.5 pl-2 text-[11px] font-semibold text-brand-ink">
                          <span className="truncate">{c.label}</span>
                          <button type="button" aria-label={`Remove ${c.label}`} onClick={() => setDraft(c.remove(draft))} className="flex h-6 w-6 items-center justify-center rounded-full">
                            <Icon name="x" size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="min-h-0 overflow-y-auto p-3">
          {current ? (
            <>
              <h3 className="mb-2 px-1 text-base font-extrabold">{current.title}</h3>
              <GroupControls group={current.key} state={draft} onChange={setDraft} companies={companies} />
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted">
              <Icon name="filter" size={28} />
              <p className="font-semibold">Select filter</p>
              <p className="text-sm">Pick a category on the left.</p>
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-3 border-t border-line bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-2xl border border-line font-semibold">
          Cancel
        </button>
        <button type="button" onClick={() => onApply(draft)} className="tabular min-h-12 flex-[2] rounded-2xl bg-brand font-bold text-on-brand">
          {count === 0 ? 'No matches' : `Show ${count} ${count === 1 ? 'company' : 'companies'}`}
        </button>
      </div>
    </div>
  );
}

/**
 * Directory filtering, search, sorting and URL state. Pure functions, unit tested.
 * Rules: choices within one filter combine with OR; different filters combine with AND.
 */
import {
  CHICAGO_AREA_CITIES,
  FAIR,
  FOCUS_AREAS,
  FUNDING_BANDS,
  FUNDING_LABELS,
  RECENT_YEARS,
  ROLE_NOT_LISTED,
  ROLES,
  STAGE_GROUPS,
  STAGE_LABELS,
  STATE_NAMES,
} from './config.ts';
import type { Company } from './types.ts';

export type SortKey = 'name' | 'booth' | 'year' | 'funding';
export type KelloggFilter = 'any' | 'yes' | 'no';

export interface FilterState {
  q: string;
  loc: string[];
  role: string[];
  stage: string[];
  focus: string[];
  fund: string[];
  /** Inclusive founded-year range; null = no limit. */
  yearMin: number | null;
  yearMax: number | null;
  kellogg: KelloggFilter;
  sort: SortKey;
}

export const EMPTY_FILTERS: FilterState = {
  q: '',
  loc: [],
  role: [],
  stage: [],
  focus: [],
  fund: [],
  yearMin: null,
  yearMax: null,
  kellogg: 'any',
  sort: 'name',
};

export type FacetKey = 'loc' | 'role' | 'stage' | 'focus' | 'fund' | 'year' | 'kellogg';

// ---------- Location groups ----------

export const CHICAGO_AREA = 'chicago-area';
export const OTHER_IL = 'other-il';

export function locationKey(c: Pick<Company, 'hqCity' | 'hqState'>): string {
  if (c.hqState === 'IL') return CHICAGO_AREA_CITIES.includes(c.hqCity) ? CHICAGO_AREA : OTHER_IL;
  return c.hqState ? `st-${c.hqState.toLowerCase()}` : 'unknown';
}

export function locationLabel(key: string): string {
  if (key === CHICAGO_AREA) return 'Chicago area';
  if (key === OTHER_IL) return 'Other Illinois';
  if (key.startsWith('st-')) {
    const st = key.slice(3).toUpperCase();
    return STATE_NAMES[st] ?? st;
  }
  return 'Unknown';
}

// ---------- Matching ----------

export function recentYearFloor(): number {
  return FAIR.year - RECENT_YEARS;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');

export function matchesSearch(c: Company, q: string): boolean {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = norm(
    [c.name, c.blurb, c.description, c.hqCity, c.focusAreas.join(' '), c.stageRaw, c.reps.map((r) => r.name).join(' ')].join(' '),
  );
  return terms.every((t) => hay.includes(t));
}

function matchesFacet(c: Company, f: FilterState, key: FacetKey): boolean {
  switch (key) {
    case 'loc':
      return !f.loc.length || f.loc.includes(locationKey(c));
    case 'role':
      return (
        !f.role.length ||
        f.role.some((r) => (r === ROLE_NOT_LISTED ? c.roles.length === 0 : (c.roles as string[]).includes(r)))
      );
    case 'stage':
      return !f.stage.length || f.stage.includes(c.stageGroup);
    case 'focus':
      return !f.focus.length || f.focus.some((t) => c.focusAreas.includes(t));
    case 'fund':
      return !f.fund.length || f.fund.includes(c.fundingBand);
    case 'year':
      if (f.yearMin == null && f.yearMax == null) return true;
      if (c.yearFounded == null) return false;
      return (f.yearMin == null || c.yearFounded >= f.yearMin) && (f.yearMax == null || c.yearFounded <= f.yearMax);
    case 'kellogg':
      return f.kellogg === 'any' || (f.kellogg === 'yes' ? c.kelloggAlumFounder === true : c.kelloggAlumFounder !== true);
  }
}

const FACETS: FacetKey[] = ['loc', 'role', 'stage', 'focus', 'fund', 'year', 'kellogg'];

export function matches(c: Company, f: FilterState, except?: FacetKey): boolean {
  if (!matchesSearch(c, f.q)) return false;
  return FACETS.every((k) => k === except || matchesFacet(c, f, k));
}

export function applyFilters(companies: Company[], f: FilterState): Company[] {
  return sortCompanies(
    companies.filter((c) => matches(c, f)),
    f.sort,
  );
}

// ---------- Sorting ----------

export function boothSortValue(b: string | null): number {
  if (!b) return Number.POSITIVE_INFINITY;
  const n = parseInt(b, 10);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

export function sortCompanies(list: Company[], sort: SortKey): Company[] {
  const byName = (a: Company, b: Company) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  const out = list.slice();
  switch (sort) {
    case 'name':
      return out.sort(byName);
    case 'booth':
      return out.sort((a, b) => boothSortValue(a.boothNumber) - boothSortValue(b.boothNumber) || byName(a, b));
    case 'year': // newest first; unknown last
      return out.sort((a, b) => (b.yearFounded ?? -1) - (a.yearFounded ?? -1) || byName(a, b));
    case 'funding': // most raised first; undisclosed last
      return out.sort((a, b) => (b.fundingUsdM ?? -1) - (a.fundingUsdM ?? -1) || byName(a, b));
  }
}

export const SORT_LABELS: Record<SortKey, string> = {
  name: 'Name A–Z',
  booth: 'Booth #',
  year: 'Newest',
  funding: 'Most funded',
};

// ---------- Facet options with live counts ----------

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

/** Options for each checkbox filter, counted against all *other* active filters. */
export function facetOptions(companies: Company[], f: FilterState): Record<'loc' | 'role' | 'stage' | 'focus' | 'fund', FacetOption[]> {
  const count = (key: FacetKey, pred: (c: Company) => boolean) =>
    companies.filter((c) => matches(c, f, key) && pred(c)).length;

  const locKeys = Array.from(new Set(companies.map(locationKey)));
  const locOrder = (k: string) => (k === CHICAGO_AREA ? 0 : k === OTHER_IL ? 1 : 2);
  locKeys.sort((a, b) => locOrder(a) - locOrder(b) || locationLabel(a).localeCompare(locationLabel(b)));

  const usedFocus = new Set(companies.flatMap((c) => c.focusAreas));
  const focusList = [...FOCUS_AREAS.filter((t) => usedFocus.has(t)), ...[...usedFocus].filter((t) => !(FOCUS_AREAS as readonly string[]).includes(t)).sort()];
  const usedStages = new Set(companies.map((c) => c.stageGroup));

  return {
    loc: locKeys.map((k) => ({ value: k, label: locationLabel(k), count: count('loc', (c) => locationKey(c) === k) })),
    role: [
      ...ROLES.map((r) => ({ value: r.id, label: r.label, count: count('role', (c) => c.roles.includes(r.id)) })),
      { value: ROLE_NOT_LISTED, label: 'Not yet listed', count: count('role', (c) => c.roles.length === 0) },
    ],
    stage: STAGE_GROUPS.filter((s) => usedStages.has(s)).map((s) => ({
      value: s,
      label: STAGE_LABELS[s],
      count: count('stage', (c) => c.stageGroup === s),
    })),
    focus: focusList.map((t) => ({ value: t, label: t, count: count('focus', (c) => c.focusAreas.includes(t)) })),
    fund: FUNDING_BANDS.map((b) => ({ value: b, label: FUNDING_LABELS[b], count: count('fund', (c) => c.fundingBand === b) })),
  };
}

export function yearBounds(companies: Company[]): [number, number] {
  const ys = companies.map((c) => c.yearFounded).filter((y): y is number => y != null);
  if (!ys.length) return [2000, FAIR.year];
  return [Math.min(...ys), Math.max(...ys)];
}

// ---------- Applied-filter chips ----------

export interface Chip {
  key: string;
  label: string;
  remove: (f: FilterState) => FilterState;
}

export function appliedChips(f: FilterState): Chip[] {
  const chips: Chip[] = [];
  const listChip = (field: 'loc' | 'role' | 'stage' | 'focus' | 'fund', labelOf: (v: string) => string) =>
    f[field].forEach((v) =>
      chips.push({ key: `${field}:${v}`, label: labelOf(v), remove: (s) => ({ ...s, [field]: s[field].filter((x) => x !== v) }) }),
    );
  if (f.q.trim()) chips.push({ key: 'q', label: `“${f.q.trim()}”`, remove: (s) => ({ ...s, q: '' }) });
  listChip('loc', locationLabel);
  listChip('role', (v) => (v === ROLE_NOT_LISTED ? 'Roles not yet listed' : (ROLES.find((r) => r.id === v)?.label ?? v)));
  listChip('stage', (v) => STAGE_LABELS[v as keyof typeof STAGE_LABELS] ?? v);
  listChip('focus', (v) => v);
  listChip('fund', (v) => FUNDING_LABELS[v as keyof typeof FUNDING_LABELS] ?? v);
  if (f.yearMin != null || f.yearMax != null) {
    const label =
      f.yearMin != null && f.yearMax == null && f.yearMin === recentYearFloor()
        ? `Founded in the last ${FAIR.year - f.yearMin} years`
        : f.yearMin != null && f.yearMax != null
          ? `Founded ${f.yearMin}–${f.yearMax}`
          : f.yearMin != null
            ? `Founded ${f.yearMin} or later`
            : `Founded ${f.yearMax} or earlier`;
    chips.push({ key: 'year', label, remove: (s) => ({ ...s, yearMin: null, yearMax: null }) });
  }
  if (f.kellogg !== 'any')
    chips.push({
      key: 'kellogg',
      label: f.kellogg === 'yes' ? 'Kellogg alum founder' : 'No Kellogg alum founder',
      remove: (s) => ({ ...s, kellogg: 'any' }),
    });
  return chips;
}

export function activeFilterCount(f: FilterState): number {
  return appliedChips({ ...f, q: '' }).length;
}

/** For the zero-results state: undo the most recently added filter (the last chip). */
export function loosenLast(f: FilterState, order: string[]): FilterState {
  const chips = appliedChips(f);
  if (!chips.length) return f;
  const byKey = new Map(chips.map((c) => [c.key, c]));
  for (let i = order.length - 1; i >= 0; i--) {
    const chip = byKey.get(order[i]);
    if (chip) return chip.remove(f);
  }
  return chips[chips.length - 1].remove(f);
}

// ---------- URL query string ----------

const LIST_FIELDS = ['loc', 'role', 'stage', 'focus', 'fund'] as const;

export function filtersToQuery(f: FilterState): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set('q', f.q.trim());
  for (const k of LIST_FIELDS) if (f[k].length) p.set(k, f[k].join('|'));
  if (f.yearMin != null) p.set('from', String(f.yearMin));
  if (f.yearMax != null) p.set('to', String(f.yearMax));
  if (f.kellogg !== 'any') p.set('kellogg', f.kellogg);
  if (f.sort !== 'name') p.set('sort', f.sort);
  return p.toString();
}

export function queryToFilters(search: string | URLSearchParams): FilterState {
  const p = typeof search === 'string' ? new URLSearchParams(search) : search;
  const list = (k: string) => (p.get(k) ?? '').split('|').filter(Boolean);
  const int = (k: string) => {
    const n = parseInt(p.get(k) ?? '', 10);
    return Number.isFinite(n) ? n : null;
  };
  const sort = p.get('sort');
  const kellogg = p.get('kellogg');
  return {
    q: p.get('q') ?? '',
    loc: list('loc'),
    role: list('role'),
    stage: list('stage'),
    focus: list('focus'),
    fund: list('fund'),
    yearMin: int('from'),
    yearMax: int('to'),
    kellogg: kellogg === 'yes' || kellogg === 'no' ? kellogg : 'any',
    sort: sort === 'booth' || sort === 'year' || sort === 'funding' ? sort : 'name',
  };
}

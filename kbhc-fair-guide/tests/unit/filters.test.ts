import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTERS, appliedChips, applyFilters, facetOptions, filtersToQuery, loosenLast, queryToFilters, recentYearFloor, yearBounds,
  type FilterState,
} from '../../src/lib/filters.ts';
import { loadCompanies } from './helpers.ts';

const companies = loadCompanies();
const f = (over: Partial<FilterState>): FilterState => ({ ...EMPTY_FILTERS, ...over });
const counts = (key: keyof ReturnType<typeof facetOptions>, state = EMPTY_FILTERS) =>
  Object.fromEntries(facetOptions(companies, state)[key].map((o) => [o.label, o.count]));

describe('filter counts match the PRD (2026 booklet)', () => {
  it('location', () => {
    expect(counts('loc')).toEqual({
      'Chicago area': 22, 'Other Illinois': 1, 'New York': 4, Georgia: 2, California: 1, Tennessee: 1, Utah: 1, Washington: 1,
    });
  });
  it('roles hiring', () => {
    expect(counts('role')).toEqual({
      'Full-time': 12, 'Summer internship': 21, 'In-quarter internship, paid': 9, 'In-quarter internship, unpaid': 23, 'Not yet listed': 3,
    });
  });
  it('stage', () => {
    expect(counts('stage')).toEqual({
      'Pre-Seed': 2, Seed: 11, 'Series A': 3, 'Series B+': 4, Growth: 3, 'Early stage, unspecified': 6,
      'Accelerator / Incubator': 1, Public: 1, 'Privately held, unspecified': 2,
    });
  });
  it('funding', () => {
    expect(counts('fund')).toEqual({ 'Under $1M': 4, '$1M to $10M': 7, '$10M to $50M': 5, '$50M+': 5, Undisclosed: 12 });
  });
  it('year range', () => {
    expect(yearBounds(companies)).toEqual([2007, 2025]);
  });
});

describe('combining filters', () => {
  it('OR within a filter, AND across filters', () => {
    const summerOrFull = applyFilters(companies, f({ role: ['summer', 'full_time'] }));
    expect(summerOrFull.every((c) => c.roles.includes('summer') || c.roles.includes('full_time'))).toBe(true);
    const both = applyFilters(companies, f({ role: ['summer'], loc: ['chicago-area'] }));
    expect(both.every((c) => c.roles.includes('summer') && c.hqState === 'IL')).toBe(true);
    expect(both.length).toBeLessThan(summerOrFull.length);
  });
  it('"not yet listed" finds companies with no roles', () => {
    expect(applyFilters(companies, f({ role: ['not_listed'] })).map((c) => c.id).sort()).toEqual(['biomesense', 'diverge-health', 'oula-health']);
  });
  it('facet counts reflect other active filters but not their own', () => {
    const state = f({ loc: ['st-ny'] });
    const loc = counts('loc', state);
    expect(loc['Chicago area']).toBe(22); // own facet ignores itself
    const role = counts('role', state);
    expect(role['Full-time']).toBe(applyFilters(companies, f({ loc: ['st-ny'], role: ['full_time'] })).length);
  });
  it('year range and "last 3 years"', () => {
    const recent = applyFilters(companies, f({ yearMin: recentYearFloor() }));
    expect(recent.every((c) => c.yearFounded! >= 2024)).toBe(true);
    expect(recent.length).toBe(companies.filter((c) => (c.yearFounded ?? 0) >= 2024).length);
    expect(applyFilters(companies, f({ yearMin: 2007, yearMax: 2007 })).map((c) => c.id)).toEqual(['heartflow']);
  });
  it('focus area tags', () => {
    const wh = applyFilters(companies, f({ focus: ["Women's health"] }));
    expect(wh.map((c) => c.id).sort()).toEqual(['hello-pom', 'liv-labs', 'oula-health', 'partum-health']);
  });
  it('Kellogg founder toggle (no flags in 2026 data yet)', () => {
    expect(applyFilters(companies, f({ kellogg: 'yes' }))).toHaveLength(0);
    expect(applyFilters(companies, f({ kellogg: 'no' }))).toHaveLength(33);
  });
  it('every single-value filter returns exactly the companies with that value', () => {
    const opts = facetOptions(companies, EMPTY_FILTERS);
    for (const key of ['loc', 'role', 'stage', 'focus', 'fund'] as const)
      for (const o of opts[key]) expect(applyFilters(companies, f({ [key]: [o.value] })).length).toBe(o.count);
  });
});

describe('search and sort', () => {
  it('searches names and description keywords', () => {
    expect(applyFilters(companies, f({ q: 'cardio' })).map((c) => c.id)).toContain('cardiosense');
    expect(applyFilters(companies, f({ q: 'hydrocephalus' })).map((c) => c.id)).toEqual(['madsci']);
    expect(applyFilters(companies, f({ q: 'medicaid primary' })).length).toBeGreaterThan(0);
  });
  it('sorts by booth, year and funding', () => {
    const byBooth = applyFilters(companies, f({ sort: 'booth' })).map((c) => Number(c.boothNumber));
    expect(byBooth).toEqual([...byBooth].sort((a, b) => a - b));
    expect(applyFilters(companies, f({ sort: 'funding' }))[0].id).toBe('cityblock-health');
    const years = applyFilters(companies, f({ sort: 'year' })).map((c) => c.yearFounded ?? 0);
    expect(years).toEqual([...years].sort((a, b) => b - a));
  });
});

describe('URL state and chips', () => {
  it('round-trips through the query string', () => {
    const s = f({ q: 'ai', loc: ['chicago-area'], role: ['summer', 'iq_paid'], focus: ["Women's health"], yearMin: 2020, kellogg: 'yes', sort: 'booth' });
    expect(queryToFilters(filtersToQuery(s))).toEqual(s);
    expect(filtersToQuery(EMPTY_FILTERS)).toBe('');
  });
  it('makes a removable chip per value and loosens the last filter', () => {
    const s = f({ role: ['summer'], stage: ['Seed'] });
    const chips = appliedChips(s);
    expect(chips.map((c) => c.label)).toEqual(['Summer internship', 'Seed']);
    expect(chips[0].remove(s).role).toEqual([]);
    expect(loosenLast(s, ['stage:Seed', 'role:summer'])).toEqual(f({ stage: ['Seed'] }));
  });
});

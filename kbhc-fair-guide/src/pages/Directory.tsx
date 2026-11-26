import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from '../components/bits.tsx';
import { CompanyCard } from '../components/CompanyCard.tsx';
import { FilterSheet, FilterSidebar } from '../components/filters.tsx';
import { Icon } from '../components/Icon.tsx';
import { activeFilterCount, appliedChips, applyFilters, EMPTY_FILTERS, loosenLast, SORT_LABELS, type SortKey } from '../lib/filters.ts';
import { LAST_QUERY_KEY, useDirectoryQuery } from '../lib/useDirectoryQuery.ts';
import { useData } from '../state/data.tsx';

export function Directory() {
  const { directory, status, error, reload } = useData();
  const { filters, query, setFilters } = useDirectoryQuery();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [q, setQ] = useState(filters.q);
  const order = useRef<string[]>([]);
  const navigate = useNavigate();
  const companies = useMemo(() => directory?.companies ?? [], [directory]);
  const results = useMemo(() => applyFilters(companies, filters), [companies, filters]);
  const chips = appliedChips(filters);

  // Remember the order filters were added, so "loosen" can undo the last one.
  useEffect(() => {
    const keys = chips.map((c) => c.key);
    order.current = [...order.current.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.current.includes(k))];
    try {
      sessionStorage.setItem(LAST_QUERY_KEY, query);
    } catch {
      /* ignore */
    }
  }, [chips, query]);

  // Debounced search box → URL.
  useEffect(() => {
    setQ(filters.q);
  }, [filters.q]);
  useEffect(() => {
    if (q === filters.q) return;
    const t = setTimeout(() => setFilters({ ...filters, q }, { replace: true }), 200);
    return () => clearTimeout(t);
  }, [q, filters, setFilters]);

  if (status === 'loading') return <Spinner label="Loading companies" />;
  if (status === 'error')
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <p className="text-lg font-bold">We couldn’t load the companies.</p>
        <p className="mt-1 text-sm text-muted">{error}</p>
        <button type="button" onClick={reload} className="mt-4 min-h-11 rounded-full bg-brand px-5 font-semibold text-on-brand">Try again</button>
      </div>
    );

  const n = results.length;
  const nFilters = activeFilterCount(filters);
  const surprise = () => {
    if (!results.length) return;
    const pick = results[Math.floor(Math.random() * results.length)];
    navigate(`/company/${pick.id}${query ? `?${query}` : ''}`);
  };

  return (
    <div className="flex gap-6">
      <FilterSidebar state={filters} onChange={(f) => setFilters(f)} companies={companies} />
      <div className="min-w-0 flex-1">
        <div className="mb-4">
          <p className="text-sm font-semibold text-brand-ink">Find your next great opportunity</p>
          <h1 className="tabular mt-0.5 text-2xl leading-tight font-extrabold sm:text-3xl" aria-live="polite">
            {n === companies.length
              ? `${n} companies are waiting to meet you`
              : n === 0
                ? 'No matches yet'
                : `${n} ${n === 1 ? 'company matches' : 'companies match'} your picks`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-[1_1_240px]">
            <span className="sr-only">Search companies</span>
            <Icon name="search" size={19} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search names or keywords (e.g. cardiology, AI)"
              className="h-12 w-full rounded-2xl border border-line bg-surface pr-3 pl-11 text-[16px] shadow-card placeholder:text-muted/80"
            />
          </label>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-4 font-semibold shadow-card lg:hidden"
          >
            <Icon name="filter" size={19} /> Filters
            {nFilters > 0 && <span className="tabular rounded-full bg-brand px-2 text-xs leading-5 text-on-brand">{nFilters}</span>}
          </button>
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-line bg-surface px-3 shadow-card sm:flex-none">
            <span className="hidden text-sm text-muted sm:inline">Sort</span>
            <select
              value={filters.sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value as SortKey })}
              className="h-full min-w-0 flex-1 bg-transparent pr-1 text-sm font-semibold"
              aria-label="Sort companies"
            >
              {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                <option key={k} value={k}>{SORT_LABELS[k]}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={surprise}
            disabled={!n}
            aria-label="Surprise me: open a random matching company"
            className="flex h-12 items-center gap-2 rounded-2xl bg-brand px-4 font-semibold text-on-brand shadow-card disabled:opacity-40"
          >
            <Icon name="shuffle" size={18} /> <span className="hidden sm:inline">Surprise me</span><span className="sm:hidden">Surprise</span>
          </button>
        </div>

        {chips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Applied filters">
            {chips.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setFilters(c.remove(filters))}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--tint-lavender)] pr-2 pl-3 text-sm font-semibold text-brand-ink"
                aria-label={`Remove filter: ${c.label}`}
              >
                {c.label}
                <Icon name="x" size={14} />
              </button>
            ))}
            <button type="button" onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })} className="min-h-9 px-2 text-sm font-semibold text-brand-ink underline-offset-2 hover:underline">
              Clear all
            </button>
          </div>
        )}

        {n === 0 ? (
          <div className="mt-10 rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
            <p className="text-4xl" aria-hidden>🔍</p>
            <p className="mt-3 text-lg font-bold">No matches yet. Try loosening a filter.</p>
            <p className="mt-1 text-sm text-muted">Every startup here is worth a hello.</p>
            <button
              type="button"
              onClick={() => setFilters(loosenLast(filters, order.current))}
              className="mt-5 min-h-11 rounded-full bg-brand px-5 font-semibold text-on-brand"
            >
              Undo last filter
            </button>
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-label="Companies">
            {results.map((c) => (
              <li key={c.id} className="flex">
                <div className="w-full">
                  <CompanyCard company={c} query={query} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {sheetOpen && (
        <FilterSheet
          initial={filters}
          companies={companies}
          onClose={() => setSheetOpen(false)}
          onApply={(f) => {
            setFilters(f);
            setSheetOpen(false);
          }}
        />
      )}
    </div>
  );
}

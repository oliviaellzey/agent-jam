import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { filtersToQuery, queryToFilters, type FilterState } from './filters.ts';

export const LAST_QUERY_KEY = 'kbhc.lastDirectoryQuery';

/**
 * Filter + sort state lives in the URL so the back button and shared links work.
 * A local copy updates immediately so controls never lag behind a tap.
 */
export function useDirectoryQuery() {
  const [params, setParams] = useSearchParams();
  const urlKey = params.toString();
  const [filters, setLocal] = useState<FilterState>(() => queryToFilters(urlKey));
  useEffect(() => {
    setLocal(queryToFilters(urlKey));
  }, [urlKey]);
  // Back/forward can land while the router's previous update is still pending,
  // so also resync straight from the address bar.
  useEffect(() => {
    const onPop = () => setLocal(queryToFilters(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const query = useMemo(() => filtersToQuery(filters), [filters]);
  const setFilters = useCallback(
    (next: FilterState, opts: { replace?: boolean } = {}) => {
      setLocal(next);
      const q = filtersToQuery(next);
      try {
        sessionStorage.setItem(LAST_QUERY_KEY, q);
      } catch {
        /* ignore */
      }
      setParams(new URLSearchParams(q), { replace: opts.replace ?? false });
    },
    [setParams],
  );
  return { filters, query, setFilters };
}

export function lastDirectoryQuery(): string {
  try {
    return sessionStorage.getItem(LAST_QUERY_KEY) ?? '';
  } catch {
    return '';
  }
}

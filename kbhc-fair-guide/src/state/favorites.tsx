import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { burstConfetti } from '../components/confetti.ts';
import { emptyFavorite, mergeFavorites, toggled } from '../lib/favorites.ts';
import type { FavoriteRow } from '../lib/types.ts';
import { useAuth } from './auth.tsx';
import { load, save } from './storage.ts';
import { useToast } from './toast.tsx';

interface FavoritesState {
  rows: Map<string, FavoriteRow>;
  isStarred(id: string): boolean;
  isVisited(id: string): boolean;
  toggleStar(id: string, name?: string): void;
  toggleVisited(id: string): void;
  starredIds: string[];
  syncing: boolean;
}

const Ctx = createContext<FavoritesState | null>(null);

/**
 * Stars and visited marks. The screen updates first; the change is saved in the
 * background and retried until it reaches the server (works on slow wifi).
 */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { backend, session } = useAuth();
  const uid = session?.userId ?? 'anon';
  const cacheKey = `kbhc.favorites.${uid}`;
  const pendingKey = `kbhc.pending.${uid}`;
  const toast = useToast();

  const [rows, setRows] = useState<Map<string, FavoriteRow>>(() => new Map(load<[string, FavoriteRow][]>(cacheKey, [])));
  const pending = useRef<Map<string, FavoriteRow>>(new Map(load<[string, FavoriteRow][]>(pendingKey, [])));
  const rowsRef = useRef(rows);
  const [syncing, setSyncing] = useState(pending.current.size > 0);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback(
    (next: Map<string, FavoriteRow>) => {
      rowsRef.current = next;
      setRows(next);
      save(cacheKey, [...next]);
    },
    [cacheKey],
  );

  const flush = useCallback(async () => {
    if (!backend) return;
    if (retry.current) clearTimeout(retry.current);
    for (const [id, row] of [...pending.current]) {
      try {
        await backend.saveFavorite(row);
        if (pending.current.get(id) === row) pending.current.delete(id);
      } catch {
        retry.current = setTimeout(() => void flush(), 5000);
        break;
      }
    }
    save(pendingKey, [...pending.current]);
    setSyncing(pending.current.size > 0);
  }, [backend, pendingKey]);

  const refresh = useCallback(async () => {
    if (!backend) return;
    try {
      const remote = await backend.loadFavorites();
      commit(mergeFavorites(rowsRef.current, remote, pending.current));
    } catch {
      /* offline: keep local copy */
    }
  }, [backend, commit]);

  useEffect(() => {
    if (!backend || !session) return;
    void flush().then(refresh);
    const unsub = backend.subscribeFavorites(() => void refresh());
    const onVisible = () => document.visibilityState === 'visible' && void flush().then(refresh);
    const onOnline = () => void flush().then(refresh);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onVisible);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onVisible);
    };
  }, [backend, session, flush, refresh]);

  const update = useCallback(
    (id: string, field: 'starred' | 'visited') => {
      const row = toggled(rowsRef.current.get(id) ?? emptyFavorite(id), field);
      const next = new Map(rowsRef.current);
      next.set(id, row);
      commit(next);
      pending.current.set(id, row);
      save(pendingKey, [...pending.current]);
      setSyncing(true);
      void flush();
      return row;
    },
    [commit, flush, pendingKey],
  );

  const toggleStar = useCallback(
    (id: string, name?: string) => {
      const row = update(id, 'starred');
      if (!row.starred) {
        toast(name ? `Removed ${name} from My List` : 'Removed from My List');
        return;
      }
      if (!load('kbhc.firstStar', false, 'session')) {
        save('kbhc.firstStar', true, 'session');
        burstConfetti();
        toast('Added to My List. Nice pick.');
      } else toast(name ? `${name} added to My List` : 'Added to My List');
    },
    [update, toast],
  );

  const value = useMemo<FavoritesState>(() => {
    const starredIds = [...rows.values()].filter((r) => r.starred).map((r) => r.companyId);
    return {
      rows,
      starredIds,
      syncing,
      isStarred: (id) => rows.get(id)?.starred ?? false,
      isVisited: (id) => rows.get(id)?.visited ?? false,
      toggleStar,
      toggleVisited: (id) => void update(id, 'visited'),
    };
  }, [rows, syncing, toggleStar, update]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFavorites() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFavorites outside FavoritesProvider');
  return v;
}

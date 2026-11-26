import type { FavoriteRow } from './types.ts';

export function emptyFavorite(companyId: string): FavoriteRow {
  return { companyId, starred: false, starredAt: null, visited: false, visitedAt: null, updatedAt: new Date(0).toISOString() };
}

export function toggled(row: FavoriteRow, field: 'starred' | 'visited', now = new Date()): FavoriteRow {
  const on = !row[field];
  const ts = now.toISOString();
  return field === 'starred'
    ? { ...row, starred: on, starredAt: on ? ts : null, updatedAt: ts }
    : { ...row, visited: on, visitedAt: on ? ts : null, updatedAt: ts };
}

/**
 * Merge server rows into local state. Unsynced local edits (pending) always win;
 * otherwise the most recently updated version wins.
 */
export function mergeFavorites(local: Map<string, FavoriteRow>, remote: FavoriteRow[], pending: Map<string, FavoriteRow>): Map<string, FavoriteRow> {
  const out = new Map<string, FavoriteRow>();
  for (const r of remote) {
    const l = local.get(r.companyId);
    out.set(r.companyId, l && l.updatedAt > r.updatedAt && pending.has(r.companyId) ? l : r);
  }
  for (const [id, p] of pending) {
    const cur = out.get(id);
    if (!cur || p.updatedAt >= cur.updatedAt) out.set(id, p);
  }
  return out;
}

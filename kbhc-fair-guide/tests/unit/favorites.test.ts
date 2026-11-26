import { describe, expect, it } from 'vitest';
import { emptyFavorite, mergeFavorites, toggled } from '../../src/lib/favorites.ts';

describe('favorites', () => {
  it('toggles star and visited with timestamps', () => {
    const a = toggled(emptyFavorite('x'), 'starred', new Date('2027-01-01T00:00:00Z'));
    expect(a).toMatchObject({ starred: true, starredAt: '2027-01-01T00:00:00.000Z' });
    expect(toggled(a, 'starred')).toMatchObject({ starred: false, starredAt: null });
    expect(toggled(a, 'visited')).toMatchObject({ starred: true, visited: true });
  });
  it('server state replaces local, except unsynced edits', () => {
    const remote = [{ ...emptyFavorite('a'), starred: true, updatedAt: '2027-01-02' }, { ...emptyFavorite('b'), starred: true, updatedAt: '2027-01-02' }];
    const pendingB = { ...emptyFavorite('b'), starred: false, updatedAt: '2027-01-03' };
    const local = new Map([['b', pendingB], ['c', { ...emptyFavorite('c'), starred: true, updatedAt: '2027-01-01' }]]);
    const merged = mergeFavorites(local, remote, new Map([['b', pendingB]]));
    expect(merged.get('a')!.starred).toBe(true);
    expect(merged.get('b')!.starred).toBe(false); // pending local un-star wins
    expect(merged.has('c')).toBe(false); // starred elsewhere and removed on server
  });
});

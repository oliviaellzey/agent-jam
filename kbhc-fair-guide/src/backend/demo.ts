/**
 * DEMO MODE ONLY (`npm run dev:demo`, e2e tests). Pretends to be Supabase in
 * the browser: any @kellogg.northwestern.edu email signs in with code 123456.
 * The company sheet is bundled here, which is why `vite build` refuses demo mode.
 */
import sheet from '../../data/companies.csv?raw';
import { parseCsvRecords } from '../lib/csv.ts';
import { rowsToCompany, sheetToRows } from '../lib/normalize.ts';
import { boothsInSvg } from '../lib/validate.ts';
import mapSvg from '../../public/map/white-auditorium.svg?raw';
import type { FavoriteRow } from '../lib/types.ts';
import type { Backend, SessionInfo } from './types.ts';

export const DEMO_CODE = '123456';
const ALLOWED = ['kellogg.northwestern.edu'];
const SESSION_KEY = 'kbhc-demo-session';
const favKey = (uid: string) => `kbhc-demo-favorites:${uid}`;
const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms));

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function createDemoBackend(): Backend {
  const listeners = new Set<(s: SessionInfo | null) => void>();
  const favListeners = new Set<() => void>();
  const emit = (s: SessionInfo | null) => listeners.forEach((l) => l(s));
  const session = () => read<SessionInfo | null>(SESSION_KEY, null);

  // Another tab = another device: storage events model cross-device sync.
  window.addEventListener('storage', (e) => {
    if (e.key === SESSION_KEY) emit(session());
    if (e.key?.startsWith('kbhc-demo-favorites:')) favListeners.forEach((l) => l());
  });

  return {
    kind: 'demo',
    async getSession() {
      return session();
    },
    onSessionChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async sendCode(email) {
      await delay();
      const domain = email.trim().toLowerCase().split('@')[1] ?? '';
      if (!ALLOWED.includes(domain)) return { ok: false, error: 'This guide is for Kellogg students. Please use your @kellogg.northwestern.edu email.' };
      return { ok: true };
    },
    async verifyCode(email, code) {
      await delay();
      if (code.trim() !== DEMO_CODE) return { ok: false, error: 'That code didn’t work or has expired. Check the latest email, or send a new code.' };
      const s = { userId: `demo-${email.trim().toLowerCase()}`, email: email.trim().toLowerCase() };
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      emit(s);
      return { ok: true };
    },
    async signOut() {
      localStorage.removeItem(SESSION_KEY);
      emit(null);
    },
    async loadDirectory() {
      await delay(200);
      const parsed = parseCsvRecords(sheet).records.map(sheetToRows);
      const companies = parsed.map((p) => rowsToCompany(p.company, p.reps, p.boothNumber));
      const assigned = new Map(parsed.filter((p) => p.boothNumber).map((p) => [p.boothNumber!, p.company.id]));
      return {
        companies,
        booths: boothsInSvg(mapSvg).map((b) => ({ boothNumber: b, companyId: assigned.get(b) ?? null })),
        updatedAt: new Date().toISOString(),
      };
    },
    async loadFavorites() {
      const s = session();
      return s ? read<FavoriteRow[]>(favKey(s.userId), []) : [];
    },
    async saveFavorite(row) {
      const s = session();
      if (!s) throw new Error('Not signed in');
      await delay(60);
      const all = read<FavoriteRow[]>(favKey(s.userId), []).filter((r) => r.companyId !== row.companyId);
      localStorage.setItem(favKey(s.userId), JSON.stringify([...all, row]));
    },
    subscribeFavorites(cb) {
      favListeners.add(cb);
      return () => favListeners.delete(cb);
    },
  };
}

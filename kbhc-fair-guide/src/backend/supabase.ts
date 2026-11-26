import { createClient, type Session } from '@supabase/supabase-js';
import { rowsToCompany, type CompanyRow, type RepRow } from '../lib/normalize.ts';
import type { FavoriteRow } from '../lib/types.ts';
import type { Backend, SessionInfo } from './types.ts';

const toInfo = (s: Session | null): SessionInfo | null => (s?.user ? { userId: s.user.id, email: s.user.email ?? '' } : null);

export function createSupabaseBackend(): Backend {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('The site is not configured yet (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');

  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'kbhc-auth' },
  });

  let current: SessionInfo | null = null;

  const friendly = (msg: string, status?: number) => {
    if (/kellogg/i.test(msg) || status === 403) return 'This guide is for Kellogg students. Please use your @kellogg.northwestern.edu email.';
    if (/rate limit|too many|security purposes/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.';
    if (/expired|invalid/i.test(msg)) return 'That code didn’t work or has expired. Check the latest email, or send a new code.';
    return msg || 'Something went wrong. Please try again.';
  };

  return {
    kind: 'supabase',
    async getSession() {
      const { data } = await sb.auth.getSession();
      current = toInfo(data.session);
      return current;
    },
    onSessionChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => {
        current = toInfo(s);
        cb(current);
      });
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      return error ? { ok: false, error: friendly(error.message, error.status) } : { ok: true };
    },
    async verifyCode(email, code) {
      const { error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
      return error ? { ok: false, error: friendly(error.message, error.status) } : { ok: true };
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async loadDirectory() {
      const [companies, reps, booths, runs] = await Promise.all([
        sb.from('companies').select('*'),
        sb.from('representatives').select('company_id, position, name, title, past_roles, linkedin_url'),
        sb.from('booths').select('booth_number, company_id'),
        sb.from('import_runs').select('ran_at').order('ran_at', { ascending: false }).limit(1),
      ]);
      const err = companies.error ?? reps.error ?? booths.error ?? runs.error;
      if (err) throw new Error(err.message);

      const rows = (companies.data ?? []) as CompanyRow[];
      const logoPaths = rows.map((r) => r.logo_path).filter((p): p is string => !!p);
      const logoUrls = new Map<string, string>();
      if (logoPaths.length) {
        const { data } = await sb.storage.from('logos').createSignedUrls(logoPaths, 60 * 60 * 24 * 7);
        for (const d of data ?? []) if (d.path && d.signedUrl) logoUrls.set(d.path, d.signedUrl);
      }
      const repsBy = new Map<string, RepRow[]>();
      for (const r of (reps.data ?? []) as RepRow[]) repsBy.set(r.company_id, [...(repsBy.get(r.company_id) ?? []), r]);
      const boothOf = new Map<string, string>();
      for (const b of booths.data ?? []) if (b.company_id) boothOf.set(b.company_id, b.booth_number);

      return {
        companies: rows.map((r) => rowsToCompany(r, repsBy.get(r.id) ?? [], boothOf.get(r.id) ?? null, r.logo_path ? (logoUrls.get(r.logo_path) ?? '') : '')),
        booths: (booths.data ?? []).map((b) => ({ boothNumber: b.booth_number, companyId: b.company_id })),
        updatedAt: runs.data?.[0]?.ran_at ?? null,
      };
    },
    async loadFavorites() {
      const { data, error } = await sb.from('favorites').select('company_id, starred, starred_at, visited, visited_at, updated_at');
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => ({
        companyId: r.company_id,
        starred: r.starred,
        starredAt: r.starred_at,
        visited: r.visited,
        visitedAt: r.visited_at,
        updatedAt: r.updated_at,
      }));
    },
    async saveFavorite(f: FavoriteRow) {
      if (!current) throw new Error('Not signed in');
      const { error } = await sb.from('favorites').upsert(
        {
          user_id: current.userId,
          company_id: f.companyId,
          starred: f.starred,
          starred_at: f.starredAt,
          visited: f.visited,
          visited_at: f.visitedAt,
          updated_at: f.updatedAt,
        },
        { onConflict: 'user_id,company_id' },
      );
      if (error) throw new Error(error.message);
    },
    subscribeFavorites(cb) {
      if (!current) return () => {};
      const channel = sb
        .channel(`favorites-${current.userId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'favorites', filter: `user_id=eq.${current.userId}` }, () => cb())
        .subscribe();
      return () => {
        void sb.removeChannel(channel);
      };
    },
  };
}

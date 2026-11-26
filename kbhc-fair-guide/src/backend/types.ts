import type { Directory, FavoriteRow } from '../lib/types.ts';

export interface SessionInfo {
  userId: string;
  email: string;
}

export type Result = { ok: true } | { ok: false; error: string };

/** Everything the UI needs from a server. Supabase in production; an in-browser fake in demo mode. */
export interface Backend {
  readonly kind: 'supabase' | 'demo';
  getSession(): Promise<SessionInfo | null>;
  onSessionChange(cb: (s: SessionInfo | null) => void): () => void;
  sendCode(email: string): Promise<Result>;
  verifyCode(email: string, code: string): Promise<Result>;
  signOut(): Promise<void>;
  loadDirectory(): Promise<Directory>;
  loadFavorites(): Promise<FavoriteRow[]>;
  saveFavorite(row: FavoriteRow): Promise<void>;
  /** Calls back when favorites change on another device. Returns an unsubscribe function. */
  subscribeFavorites(cb: () => void): () => void;
}

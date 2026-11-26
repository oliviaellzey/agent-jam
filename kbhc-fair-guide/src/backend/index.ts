import type { Backend } from './types.ts';

let backend: Promise<Backend> | null = null;

/**
 * __DEMO__ is a build-time constant, so in a production build the demo branch
 * (and the company sheet it imports) is removed entirely.
 */
export function getBackend(): Promise<Backend> {
  if (!backend) {
    backend = __DEMO__
      ? import('./demo.ts').then((m) => m.createDemoBackend())
      : import('./supabase.ts').then((m) => m.createSupabaseBackend());
  }
  return backend;
}

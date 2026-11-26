/** Small wrappers so a blocked or full storage never breaks the page. */
export function load<T>(key: string, fallback: T, store: 'local' | 'session' = 'local'): T {
  try {
    const v = (store === 'local' ? localStorage : sessionStorage).getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown, store: 'local' | 'session' = 'local') {
  try {
    (store === 'local' ? localStorage : sessionStorage).setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

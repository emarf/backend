type LoaderOptions = {
  ttlMs?: number;
  now?: () => number;
};

// Task 05. An in-memory cache in front of a slow load (a heavy query, another service). get(key)
// returns the cached value while it is younger than ttlMs, and calls load(key) otherwise.
// A hot key expires, and a thousand requests for it arrive in the same second: load must run
// once for all of them, not a thousand times. A failed load is not cached: the next get tries
// again.
export function createCachedLoader<T>(
  load: (key: string) => Promise<T>,
  { ttlMs = 1000, now = Date.now }: LoaderOptions = {},
) {
  const cache = new Map<string, { value: Promise<T>; expiresAt: number }>();

  return function get(key: string): Promise<T> {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > now()) {
      return hit.value;
    }

    const value = load(key);
    cache.set(key, { value, expiresAt: now() + ttlMs });

    value.catch(() => cache.delete(key));

    return value;
  };
}

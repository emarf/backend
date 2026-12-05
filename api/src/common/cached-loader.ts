type LoaderOptions = {
  ttlMs?: number;
  now?: () => number;
};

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

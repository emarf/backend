import type { Redis } from './redis';

export type LockResult<T> = { status: 'done'; value: T } | { status: 'busy' };

// Task 05. A distributed lock: run `fn` only if nobody else, in any process, holds the lock
// `name`. Keep it under `lock:<name>`. 'busy' if it is taken (do not wait). Release it when
// `fn` finishes or throws. If the process dies inside `fn`, the lock must free itself after
// `ttlMs`. And a caller must never release a lock that is no longer its own.
export async function withLock<T>(
  redis: Redis,
  name: string,
  ttlMs: number,
  fn: () => Promise<T>,
  pause: () => Promise<void> = async () => {},
): Promise<LockResult<T>> {
  const key = `lock:${name}`;
  const taken = await redis.exists(key);
  await pause();

  if (taken) return { status: 'busy' };
  await redis.set(key, '1');
  try {
    return { status: 'done', value: await fn() };
  } finally {
    await redis.del(key);
  }
}

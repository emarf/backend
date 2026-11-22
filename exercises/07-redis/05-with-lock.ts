import { randomUUID } from 'node:crypto';
import type { Redis } from './redis';

export type LockResult<T> = { status: 'done'; value: T } | { status: 'busy' };

const RELEASE_LOCK =
  "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0";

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
  await pause();

  const uniqueId = randomUUID();

  const answer = await redis.set(key, uniqueId, {
    condition: 'NX',
    expiration: { type: 'PX', value: ttlMs },
  });

  if (!answer) return { status: 'busy' };

  try {
    return { status: 'done', value: await fn() };
  } finally {
    await redis.eval(RELEASE_LOCK, { keys: [key], arguments: [uniqueId] });
  }
}

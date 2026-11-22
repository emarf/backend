import type { Redis } from './redis';

// Task 03. A rate limiter: `clientId` may make at most `limit` requests per window of
// `windowSeconds`. Return true to let the request through, false to answer 429.
// Use one counter per client under a key that starts with `rate:`. When the window is over,
// the client may go again.
export async function allowRequest(
  redis: Redis,
  clientId: string,
  limit: number,
  windowSeconds: number,
  pause: () => Promise<void> = async () => {},
): Promise<boolean> {
  const key = `rate:${clientId}`;
  const count = Number(await redis.get(key));
  await pause();

  if (count >= limit) return false;
  await redis.set(key, String(count + 1));
  return true;
}

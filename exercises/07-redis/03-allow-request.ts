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
  const [count] = await redis
    .multi()
    .incr(key)
    .expire(key, windowSeconds, 'NX')
    .exec();

  await pause();

  return Number(count) <= limit;
}

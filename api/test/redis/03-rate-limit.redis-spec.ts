import { allowRequest } from '../../../exercises/07-redis/03-allow-request';
import type { Redis } from '../../../exercises/07-redis/redis';
import { barrier, connectRedis, sleep, times, together } from './helpers';

describe('07 · 03 Rate limiting', () => {
  let redis: Redis;

  beforeAll(async () => {
    redis = await connectRedis();
  });

  beforeEach(() => redis.flushDb());

  afterAll(() => redis.close());

  const inTurn = async (n: number, call: () => Promise<boolean>) => {
    const results: boolean[] = [];
    for (let i = 0; i < n; i += 1) results.push(await call());
    return results;
  };

  it('five requests with a limit of five pass, the sixth does not', async () => {
    const results = await inTurn(6, () => allowRequest(redis, 'u1', 5, 60));

    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it('clients do not share a limit', async () => {
    await inTurn(5, () => allowRequest(redis, 'u1', 5, 60));

    expect(await allowRequest(redis, 'u2', 5, 60)).toBe(true);
  });

  it('twenty requests at the same moment with a limit of five: exactly five pass', async () => {
    const pause = barrier(20);

    const results = await together(
      times(20, () => () => allowRequest(redis, 'u1', 5, 60, pause)),
    );

    expect(results.filter(Boolean)).toHaveLength(5);
  });

  it('every rate: key has a TTL no longer than the window, so nothing stays forever', async () => {
    await allowRequest(redis, 'u1', 5, 60);

    const keys = await redis.keys('rate:*');
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const ttl = await redis.ttl(key);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(60);
    }
  });

  it('after the window is over the client may go again', async () => {
    await inTurn(3, () => allowRequest(redis, 'u1', 2, 1));

    await sleep(2100);

    expect(await allowRequest(redis, 'u1', 2, 1)).toBe(true);
  });
});

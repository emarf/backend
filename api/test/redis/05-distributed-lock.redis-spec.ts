import { withLock } from '../../../exercises/07-redis/05-with-lock';
import type { Redis } from '../../../exercises/07-redis/redis';
import { barrier, connectRedis, sleep, times, together } from './helpers';

describe('07 · 05 Distributed lock', () => {
  let redis: Redis;

  beforeAll(async () => {
    redis = await connectRedis();
  });

  beforeEach(() => redis.flushDb());

  afterAll(() => redis.close());

  it('runs fn, returns its value and releases the lock', async () => {
    const result = await withLock(redis, 'report', 5000, async () => 42);

    expect(result).toEqual({ status: 'done', value: 42 });
    expect(await redis.exists('lock:report')).toBe(0);
  });

  it('fn throws: the error comes out and the lock is released', async () => {
    await expect(
      withLock(redis, 'report', 5000, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(await redis.exists('lock:report')).toBe(0);
  });

  it('while fn runs the lock has a TTL of at most ttlMs', async () => {
    let pttl = 0;

    await withLock(redis, 'report', 5000, async () => {
      pttl = await redis.pTTL('lock:report');
    });

    expect(pttl).toBeGreaterThan(0);
    expect(pttl).toBeLessThanOrEqual(5000);
  });

  it('five callers at the same moment: fn runs once, the other four are busy', async () => {
    const pause = barrier(5);
    let runs = 0;

    const results = await together(
      times(
        5,
        () => () =>
          withLock(
            redis,
            'report',
            5000,
            async () => {
              runs += 1;
              await sleep(100);
            },
            pause,
          ),
      ),
    );

    expect(runs).toBe(1);
    expect(results.filter((r) => r.status === 'busy')).toHaveLength(4);
  });

  it('a slow caller whose lock expired does not release the lock of the next one', async () => {
    // A takes longer than its TTL; the lock expires and B takes it while A is still running
    const a = withLock(redis, 'report', 100, () => sleep(300));
    await sleep(200);
    let bHoldsAfterA: number | undefined;
    const b = withLock(redis, 'report', 5000, async () => {
      await a;
      bHoldsAfterA = await redis.exists('lock:report');
    });

    await Promise.all([a, b]);

    expect(bHoldsAfterA).toBe(1);
  });
});

import { holdSeat } from '../../../exercises/07-redis/04-hold-seat';
import type { Redis } from '../../../exercises/07-redis/redis';
import { barrier, connectRedis, sleep, times, together } from './helpers';

describe('07 · 04 Holding a seat', () => {
  let redis: Redis;

  beforeAll(async () => {
    redis = await connectRedis();
  });

  beforeEach(() => redis.flushDb());

  afterAll(() => redis.close());

  it('a free seat: held, by this user, for ttlSeconds', async () => {
    expect(await holdSeat(redis, 1, 7, 42, 600)).toBe('held');

    expect(await redis.get('hold:1:7')).toBe('42');
    const ttl = await redis.ttl('hold:1:7');
    expect(ttl).toBeGreaterThan(590);
    expect(ttl).toBeLessThanOrEqual(600);
  });

  it('a seat somebody else holds: taken, and the hold stays theirs', async () => {
    await holdSeat(redis, 1, 7, 42, 600);

    expect(await holdSeat(redis, 1, 7, 43, 600)).toBe('taken');
    expect(await redis.get('hold:1:7')).toBe('42');
  });

  it('your own seat again: held', async () => {
    await holdSeat(redis, 1, 7, 42, 600);

    expect(await holdSeat(redis, 1, 7, 42, 600)).toBe('held');
  });

  it('ten users, one seat, the same moment: exactly one holds it', async () => {
    const pause = barrier(10);

    const results = await together(
      times(10, (i) => () => holdSeat(redis, 1, 7, 100 + i, 600, pause)),
    );

    expect(results.filter((r) => r === 'held')).toHaveLength(1);
    const winner = 100 + results.indexOf('held');
    expect(await redis.get('hold:1:7')).toBe(String(winner));
  });

  it('a hold nobody paid for frees itself after ttlSeconds', async () => {
    await holdSeat(redis, 1, 7, 42, 1);

    await sleep(1100);

    expect(await holdSeat(redis, 1, 7, 43, 600)).toBe('held');
  });
});

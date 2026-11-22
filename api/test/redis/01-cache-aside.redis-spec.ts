import { Pool } from 'pg';
import {
  EVENT_TTL_SECONDS,
  getEvent,
} from '../../../exercises/07-redis/01-get-event';
import type { Redis } from '../../../exercises/07-redis/redis';
import { connectRedis, createPool } from './helpers';

describe('07 · 01 Cache-aside', () => {
  let db: Pool;
  let redis: Redis;

  beforeAll(async () => {
    db = createPool();
    redis = await connectRedis();
  });

  beforeEach(async () => {
    await redis.flushDb();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await db.end();
    await redis.close();
  });

  it('a miss reads the event from Postgres', async () => {
    const { rows } = await db.query(
      'SELECT title, base_price FROM events WHERE id = 1',
    );

    expect(await getEvent(db, redis, 1)).toMatchObject({
      id: 1,
      title: rows[0].title,
      basePrice: rows[0].base_price,
    });
  });

  it('a miss stores the event under event:<id> as JSON, with a TTL', async () => {
    await getEvent(db, redis, 1);

    const cached = await redis.get('event:1');
    expect(cached).not.toBeNull();
    expect(JSON.parse(cached!)).toMatchObject({ id: 1 });
    const ttl = await redis.ttl('event:1');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(EVENT_TTL_SECONDS);
  });

  it('a hit does not touch Postgres', async () => {
    await getEvent(db, redis, 1);
    const query = jest.spyOn(db, 'query');

    await getEvent(db, redis, 1);

    expect(query).not.toHaveBeenCalled();
  });

  it('a hit returns exactly what the miss returned', async () => {
    const miss = await getEvent(db, redis, 1);
    const hit = await getEvent(db, redis, 1);

    expect(hit).toEqual(miss);
  });

  it('an unknown id: null, on the first call and on the second', async () => {
    expect(await getEvent(db, redis, 999999)).toBeNull();
    expect(await getEvent(db, redis, 999999)).toBeNull();
  });
});

import { Pool } from 'pg';
import { renameEvent } from '../../../exercises/07-redis/02-rename-event';
import type { Redis } from '../../../exercises/07-redis/redis';
import { connectRedis, createPool } from './helpers';

const EVENT = 2;

describe('07 · 02 Invalidation', () => {
  let db: Pool;
  let redis: Redis;
  let originalTitle: string;

  beforeAll(async () => {
    db = createPool();
    redis = await connectRedis();
    const { rows } = await db.query('SELECT title FROM events WHERE id = $1', [
      EVENT,
    ]);
    originalTitle = rows[0].title;
  });

  beforeEach(() => redis.flushDb());

  afterEach(() =>
    db.query('UPDATE events SET title = $2 WHERE id = $1', [
      EVENT,
      originalTitle,
    ]),
  );

  afterAll(async () => {
    await db.end();
    await redis.close();
  });

  // What task 01 does on a miss, written out here so this task does not depend on yours
  const readThrough = async () => {
    if (await redis.exists(`event:${EVENT}`)) return;
    const { rows } = await db.query('SELECT title FROM events WHERE id = $1', [
      EVENT,
    ]);
    await redis.set(`event:${EVENT}`, JSON.stringify({ title: rows[0].title }));
  };

  const cachedTitle = async () => {
    const cached = await redis.get(`event:${EVENT}`);
    return cached === null ? null : JSON.parse(cached).title;
  };

  it('renames the event in Postgres', async () => {
    await renameEvent(db, redis, EVENT, 'Renamed');

    const { rows } = await db.query('SELECT title FROM events WHERE id = $1', [
      EVENT,
    ]);
    expect(rows[0].title).toBe('Renamed');
  });

  it('the old title is not in the cache after a rename', async () => {
    await readThrough();

    await renameEvent(db, redis, EVENT, 'Renamed');

    expect([null, 'Renamed']).toContain(await cachedTitle());
  });

  it('a reader in the middle of a rename does not leave the old title in the cache', async () => {
    await readThrough();

    await renameEvent(db, redis, EVENT, 'Renamed', readThrough);

    expect([null, 'Renamed']).toContain(await cachedTitle());
  });
});

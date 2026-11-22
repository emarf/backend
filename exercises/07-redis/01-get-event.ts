import type { Pool } from 'pg';
import type { Redis } from './redis';

export type CachedEvent = {
  id: number;
  title: string;
  startsAt: string;
  basePrice: string;
};

export const EVENT_TTL_SECONDS = 60;

const eventToResponse = (event: {
  id: number;
  title: string;
  starts_at: Date;
  base_price: string;
}) => ({
  id: event.id,
  title: event.title,
  startsAt: event.starts_at.toISOString(),
  basePrice: event.base_price,
});

// Task 01. Return the event, or null if there is none. The event page is the hottest read in
// the app, so put a cache in front of Postgres: key `event:<id>`, a JSON string, a TTL of
// EVENT_TTL_SECONDS. A cache hit must not touch Postgres and must return exactly what a miss returns.
export async function getEvent(
  pool: Pool,
  redis: Redis,
  id: number,
): Promise<CachedEvent | null> {
  const data = await redis.get(`event:${id}`);

  if (!data) {
    const { rows } = await pool.query<{
      id: number;
      title: string;
      starts_at: Date;
      base_price: string;
    }>('SELECT id, title, starts_at, base_price FROM events WHERE id = $1', [
      id,
    ]);

    if (!rows[0]) return null;

    const result = eventToResponse(rows[0]);

    await redis.set(`event:${id}`, JSON.stringify(result), {
      expiration: { type: 'EX', value: EVENT_TTL_SECONDS },
    });

    return result;
  }

  return JSON.parse(data);
}

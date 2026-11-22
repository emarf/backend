import type { Pool } from 'pg';
import type { Redis } from './redis';

// Task 02. Rename the event. Task 01 caches events under `event:<id>`, so after a rename the
// cache must not keep serving the old title. The starter does invalidate, but at the wrong moment:
// a reader that comes in at `pause()` puts the old title back into the cache for a whole TTL.
export async function renameEvent(
  pool: Pool,
  redis: Redis,
  id: number,
  title: string,
  pause: () => Promise<void> = async () => {},
): Promise<void> {
  await pool.query('UPDATE events SET title = $2 WHERE id = $1', [id, title]);
  await pause();
  await redis.del(`event:${id}`);
}

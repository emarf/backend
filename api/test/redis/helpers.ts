import { Pool } from 'pg';
import { createRedis, type Redis } from '../../../exercises/07-redis/redis';

export { barrier, times, together } from '../concurrency/helpers';

export const createPool = () =>
  new Pool({ connectionString: process.env.DATABASE_URL });

// A connected client on the test database; each test starts from an empty one with `flushDb()`
export async function connectRedis(): Promise<Redis> {
  const redis = createRedis(process.env.REDIS_URL!);
  await redis.connect();
  return redis;
}

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

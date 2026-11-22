import { createClient } from 'redis';
import baseSetup from '../global-setup';

// The test Postgres database as in the other modules, plus a check that Redis is up
export default async function globalSetup(): Promise<void> {
  await baseSetup();
  const redis = createClient({ url: 'redis://localhost:6379/1' });
  redis.on('error', () => {});
  try {
    await redis.connect();
  } catch {
    throw new Error(
      'Cannot connect to Redis on localhost:6379. Is it running? Try: pnpm db:up',
    );
  }
  await redis.close();
}

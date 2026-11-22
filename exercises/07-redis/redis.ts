import { createClient } from 'redis';

export const createRedis = (url: string) => createClient({ url });

// The type of a node-redis client, the one every task gets
export type Redis = ReturnType<typeof createRedis>;

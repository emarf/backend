import type { Redis } from './redis';

// Task 04. A buyer picks a seat and gets `ttlSeconds` to pay. Hold the seat in Redis under
// `hold:<eventId>:<seatNo>`, with the user id as the value. 'held' if the seat is now held by
// `userId` (asking again for your own seat is fine), 'taken' if somebody else holds it.
// If the buyer never pays, the hold disappears by itself after `ttlSeconds`.
export async function holdSeat(
  redis: Redis,
  eventId: number,
  seatNo: number,
  userId: number,
  ttlSeconds: number,
  pause: () => Promise<void> = async () => {},
): Promise<'held' | 'taken'> {
  const key = `hold:${eventId}:${seatNo}`;

  const answer = await redis.set(key, String(userId), {
    condition: 'NX',
    expiration: { type: 'EX', value: ttlSeconds },
  });

  if (answer === 'OK') {
    return 'held';
  }

  await pause();

  const holder = await redis.get(key);

  return holder === String(userId) ? 'held' : 'taken';
}

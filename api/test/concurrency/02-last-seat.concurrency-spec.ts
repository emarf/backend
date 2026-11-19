import { Pool } from 'pg';
import { buySeat } from '../../../exercises/06-concurrency/02-buy-seat';
import { barrier, createPool, times, together } from './helpers';

// Seats from 9001 up are never used by the seed data, so the tests own them
const SEAT = 9001;
const EVENT = 1;

describe('06 · 02 Two people, one seat', () => {
  let db: Pool;
  const orders: number[] = [];

  beforeAll(() => {
    db = createPool();
  });

  afterEach(async () => {
    await db.query('DELETE FROM tickets WHERE seat_no > 9000');
    await db.query('DELETE FROM orders WHERE id = ANY($1)', [orders]);
    orders.length = 0;
  });

  afterAll(() => db.end());

  const newOrder = async (): Promise<number> => {
    const { rows } = await db.query(
      "INSERT INTO orders (user_id, status, created_at) VALUES (1, 'pending', now()) RETURNING id",
    );
    orders.push(rows[0].id);
    return rows[0].id;
  };

  const ticketsForSeat = async (seat: number) =>
    (
      await db.query(
        'SELECT order_id, price FROM tickets WHERE event_id = $1 AND seat_no = $2',
        [EVENT, seat],
      )
    ).rows;

  it('a free seat: ok, and the ticket is in the order at the base price', async () => {
    const order = await newOrder();
    const { rows } = await db.query(
      'SELECT base_price FROM events WHERE id = $1',
      [EVENT],
    );

    expect(await buySeat(db, order, EVENT, SEAT)).toBe('ok');
    expect(await ticketsForSeat(SEAT)).toEqual([
      { order_id: order, price: rows[0].base_price },
    ]);
  });

  it('a taken seat: taken, and the first buyer keeps it', async () => {
    const first = await newOrder();
    const second = await newOrder();
    await buySeat(db, first, EVENT, SEAT);

    expect(await buySeat(db, second, EVENT, SEAT)).toBe('taken');
    expect((await ticketsForSeat(SEAT)).map((t) => t.order_id)).toEqual([
      first,
    ]);
  });

  it('ten buyers, one seat, the same moment: exactly one ok, nine taken, nobody gets an error', async () => {
    const buyers = await Promise.all(times(10, () => newOrder()));
    const pause = barrier(10);

    const results = await together(
      buyers.map((order) => () => buySeat(db, order, EVENT, SEAT, pause)),
    );

    expect(results.filter((r) => r === 'ok')).toHaveLength(1);
    expect(results.filter((r) => r === 'taken')).toHaveLength(9);
    expect(await ticketsForSeat(SEAT)).toHaveLength(1);
  });

  it('ten buyers, ten different seats, the same moment: everyone gets a seat', async () => {
    const buyers = await Promise.all(times(10, () => newOrder()));
    const pause = barrier(10);

    const results = await together(
      buyers.map(
        (order, i) => () => buySeat(db, order, EVENT, SEAT + i, pause),
      ),
    );

    expect(results).toEqual(times(10, () => 'ok'));
  });
});

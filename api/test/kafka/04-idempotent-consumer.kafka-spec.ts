import { Pool } from 'pg';
import { handleOrderPaid } from '../../../exercises/08-kafka/04-handle-order-paid';
import {
  barrier,
  createPool,
  newOrder,
  orderPaid,
  resetLab,
  times,
  together,
} from './helpers';

describe('08 · 04 An idempotent consumer', () => {
  let db: Pool;
  let order: number;

  beforeAll(async () => {
    db = createPool();
    order = await newOrder(db, 'paid');
  });

  beforeEach(() => resetLab(db));

  afterAll(async () => {
    await resetLab(db);
    await db.query('DELETE FROM orders WHERE id = $1', [order]);
    await db.end();
  });

  const emails = async () =>
    (await db.query('SELECT order_id, kind FROM lab.emails')).rows;

  it('a new event: sent, one tickets email for the order', async () => {
    expect(await handleOrderPaid(db, orderPaid(order))).toBe('sent');

    expect(await emails()).toEqual([{ order_id: order, kind: 'tickets' }]);
  });

  it('the same event again: duplicate, still one email', async () => {
    const event = orderPaid(order);
    await handleOrderPaid(db, event);

    expect(await handleOrderPaid(db, event)).toBe('duplicate');
    expect(await emails()).toHaveLength(1);
  });

  it('the same event five times at once: one sent, four duplicates, one email', async () => {
    const event = orderPaid(order);
    const pause = barrier(5);

    const results = await together(
      times(5, () => () => handleOrderPaid(db, event, pause)),
    );

    expect(results.filter((r) => r === 'sent')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(4);
    expect(await emails()).toHaveLength(1);
  });

  it('two different events of one order: two emails', async () => {
    await handleOrderPaid(db, orderPaid(order));
    await handleOrderPaid(db, orderPaid(order));

    expect(await emails()).toHaveLength(2);
  });

  it('the email fails: the error comes out and the event is not marked as handled', async () => {
    const event = orderPaid(999999); // no such order, so the email insert fails

    await expect(handleOrderPaid(db, event)).rejects.toThrow();

    const { rows } = await db.query(
      'SELECT 1 FROM lab.processed_events WHERE event_id = $1',
      [event.eventId],
    );
    expect(rows).toHaveLength(0);
  });
});

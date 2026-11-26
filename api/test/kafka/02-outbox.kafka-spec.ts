import { Pool } from 'pg';
import { payOrder } from '../../../exercises/08-kafka/02-pay-order';
import { ORDER_PAID_TOPIC } from '../../../exercises/08-kafka/kafka';
import {
  createPool,
  fakePublisher,
  newOrder,
  resetLab,
  together,
} from './helpers';

describe('08 · 02 The transactional outbox', () => {
  let db: Pool;
  const orders: number[] = [];

  beforeAll(() => {
    db = createPool();
  });

  beforeEach(() => resetLab(db));

  afterEach(async () => {
    await db.query('DELETE FROM orders WHERE id = ANY($1)', [orders]);
    orders.length = 0;
  });

  afterAll(() => db.end());

  const order = async (status = 'pending') => {
    const id = await newOrder(db, status);
    orders.push(id);
    return id;
  };

  const status = async (id: number) =>
    (await db.query('SELECT status FROM orders WHERE id = $1', [id])).rows[0]
      .status;

  const outbox = async () =>
    (await db.query('SELECT topic, key, payload FROM lab.outbox ORDER BY id'))
      .rows;

  it('a pending order: paid, and one OrderPaid row in the outbox', async () => {
    const id = await order();

    expect(await payOrder(db, fakePublisher().publisher, id)).toBe('paid');

    expect(await status(id)).toBe('paid');
    const rows = await outbox();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      topic: ORDER_PAID_TOPIC,
      key: String(id),
      payload: { orderId: id, userId: 1 },
    });
    expect(rows[0].payload.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(rows[0].payload.paidAt).getTime()).not.toBeNaN();
  });

  it('Kafka is down: the order is still paid, and its event waits in the outbox', async () => {
    const id = await order();

    await expect(
      payOrder(db, fakePublisher({ fail: true }).publisher, id),
    ).resolves.toBe('paid');

    expect(await status(id)).toBe('paid');
    expect(await outbox()).toHaveLength(1);
  });

  it('an order that is not pending: not_pending, and no event', async () => {
    const id = await order('cancelled');

    expect(await payOrder(db, fakePublisher().publisher, id)).toBe(
      'not_pending',
    );
    expect(await outbox()).toHaveLength(0);
  });

  it('two payments of one order at once: one paid, one event', async () => {
    const id = await order();
    const { publisher } = fakePublisher();

    const results = await together([
      () => payOrder(db, publisher, id),
      () => payOrder(db, publisher, id),
    ]);

    expect(results.sort()).toEqual(['not_pending', 'paid']);
    expect(await outbox()).toHaveLength(1);
  });
});

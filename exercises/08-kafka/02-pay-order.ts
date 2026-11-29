import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { ORDER_PAID_TOPIC, type OrderPaid, type Publisher } from './kafka';

// Task 02. Mark a pending order as paid and tell the rest of the system: an OrderPaid event
// on ORDER_PAID_TOPIC, keyed by the order id. 'not_pending' if the order is not pending.
// Once an order is paid, its event must reach Kafka sooner or later, even if Kafka is down
// right now. Keep the `producer` parameter, even if your solution has no use for it.
export async function payOrder(
  pool: Pool,
  producer: Publisher,
  orderId: number,
): Promise<'paid' | 'not_pending'> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query<{ user_id: number; paid_at: Date }>(
      `UPDATE orders SET status = 'paid', paid_at = now()
    WHERE id = $1 AND status = 'pending'
    RETURNING user_id, paid_at`,
      [orderId],
    );

    if (!rows[0]) {
      await client.query('COMMIT');
      return 'not_pending';
    }

    const event: OrderPaid = {
      eventId: randomUUID(),
      orderId,
      userId: rows[0].user_id,
      paidAt: rows[0].paid_at.toISOString(),
    };

    await client.query(
      `
      INSERT INTO lab.outbox (topic, key, payload)
      VALUES ($1, $2, $3)
      `,
      [ORDER_PAID_TOPIC, String(orderId), event],
    );

    await client.query('COMMIT');

    return 'paid';
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

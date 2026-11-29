import type { Pool } from 'pg';
import type { OrderPaid } from './kafka';

// Task 04. The email service gets OrderPaid and sends the "your tickets" email. Here sending is
// a row in lab.emails, kind 'tickets'. Kafka delivers at least once, so the same event can come
// twice, or five times at once. 'sent' the first time, 'duplicate' every other time: one event,
// one email. Two different events are two emails, even for the same order.
export async function handleOrderPaid(
  pool: Pool,
  event: OrderPaid,
  pause: () => Promise<void> = async () => {},
): Promise<'sent' | 'duplicate'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rowCount } = await client.query(
      `
      INSERT INTO lab.processed_events (event_id) VALUES ($1) ON CONFLICT (event_id) DO NOTHING
      `,
      [event.eventId],
    );

    if (rowCount === 0) {
      await client.query('COMMIT');
      return 'duplicate';
    }

    await pause();
    await client.query(
      "INSERT INTO lab.emails (order_id, kind) VALUES ($1, 'tickets')",
      [event.orderId],
    );

    await client.query('COMMIT');
    return 'sent';
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

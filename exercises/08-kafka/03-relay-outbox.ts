import type { Pool } from 'pg';
import type { Publisher } from './kafka';

type OutboxRow = { id: string; topic: string; key: string; payload: unknown };

// Task 03. The outbox relay. Take up to `batchSize` unsent rows from lab.outbox, oldest first,
// send each one to its topic (key = row.key, value = the payload as a JSON string), mark them
// sent and return how many were sent. Several relays run at the same time, and every row must
// go out once. If Kafka fails, the rows must stay unsent, so the next run sends them.
export async function relayOutbox(
  pool: Pool,
  producer: Publisher,
  batchSize = 100,
  pause: () => Promise<void> = async () => {},
): Promise<number> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const { rows } = await client.query<OutboxRow>(
      `SELECT id, topic, key, payload FROM lab.outbox
    WHERE sent_at IS NULL ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED;`,
      [batchSize],
    );
    await pause();

    for (const row of rows) {
      await producer.send({
        topic: row.topic,
        messages: [{ key: row.key, value: JSON.stringify(row.payload) }],
      });
    }

    await client.query(
      'UPDATE lab.outbox SET sent_at = now() WHERE id = ANY($1)',
      [rows.map((row) => row.id)],
    );

    await client.query('COMMIT');

    return rows.length;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

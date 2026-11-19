import type { Pool } from 'pg';

// Task 03. Move `amountCents` from one wallet to another, all or nothing.
// 'insufficient_funds' when the sender has less, and then nothing changes.
// Correct for one transfer at a time. Two transfers in opposite directions at once: one dies.
export async function transfer(
  pool: Pool,
  fromId: number,
  toId: number,
  amountCents: number,
  pause: () => Promise<void> = async () => {},
): Promise<'ok' | 'insufficient_funds'> {
  // A transaction lives on one connection, so take one from the pool and keep it to the end
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const from = await client.query<{ balance_cents: number }>(
      'SELECT balance_cents FROM lab.wallets WHERE id = $1 FOR UPDATE',
      [fromId],
    );

    await pause();

    await client.query('SELECT 1 FROM lab.wallets WHERE id = $1 FOR UPDATE', [
      toId,
    ]);

    if (from.rows[0].balance_cents < amountCents) {
      await client.query('ROLLBACK');
      return 'insufficient_funds';
    }

    await client.query(
      'UPDATE lab.wallets SET balance_cents = balance_cents - $2 WHERE id = $1',
      [fromId, amountCents],
    );
    await client.query(
      'UPDATE lab.wallets SET balance_cents = balance_cents + $2 WHERE id = $1',
      [toId, amountCents],
    );
    await client.query('COMMIT');
    return 'ok';
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

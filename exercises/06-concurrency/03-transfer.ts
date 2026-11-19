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
  if (!fromId || !toId || fromId === toId) {
    throw new Error('Cannot transfer to the same wallet');
  }

  // A transaction lives on one connection, so take one from the pool and keep it to the end
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows, rowCount } = await client.query<{
      id: number;
      balance_cents: number;
    }>(
      'SELECT id, balance_cents FROM lab.wallets WHERE id IN ($1,$2) ORDER BY id FOR UPDATE',
      [fromId, toId],
    );

    if (rowCount !== 2) {
      throw new Error('Wallet not found');
    }

    const from = rows.find((row) => row.id === fromId);

    if (!from) {
      throw new Error('Wallet not found');
    }

    await pause();

    if (from.balance_cents < amountCents) {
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

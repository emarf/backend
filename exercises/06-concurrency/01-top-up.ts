import type { Pool } from 'pg';

// Task 01. Add `amountCents` to a wallet and return the new balance.
// It works when one request comes at a time. Ten top-ups at once lose money.
// `pause` is for the tests: they stop every caller there to make the race certain.
// Keep the parameter: if your fix has no gap between a read and a write, it simply goes unused.
export async function topUp(
  pool: Pool,
  walletId: number,
  amountCents: number,
  pause: () => Promise<void> = async () => {},
): Promise<number> {
  await pause();

  const { rows } = await pool.query<{ balance_cents: number }>(
    'UPDATE lab.wallets SET balance_cents = balance_cents + $2 WHERE id = $1 RETURNING balance_cents',
    [walletId, amountCents],
  );

  return rows[0].balance_cents;
}

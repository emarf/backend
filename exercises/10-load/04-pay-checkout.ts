import type { Pool } from 'pg';

// The payment provider: charges the amount and returns its charge id. It is a network call
// (~100 ms), and it is idempotent by checkout id: charging the same checkout twice takes the
// money once and returns the same id (module 6, task 05; module 9, task 03).
export type Charge = (
  checkoutId: number,
  amountCents: number,
) => Promise<string>;

// Task 04. Pays a checkout in lab.checkouts. Correct, but under load the app runs out of
// database connections: while payments are going on, every other request waits for the pool.
export async function payCheckout(
  pool: Pool,
  checkoutId: number,
  charge: Charge,
): Promise<'paid' | 'already_paid'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{
      amount_cents: number;
      status: string;
    }>(
      'SELECT amount_cents, status FROM lab.checkouts WHERE id = $1 FOR UPDATE',
      [checkoutId],
    );
    if (rows[0].status === 'paid') {
      await client.query('ROLLBACK');
      return 'already_paid';
    }

    const chargeId = await charge(checkoutId, rows[0].amount_cents);

    await client.query(
      `UPDATE lab.checkouts SET status = 'paid', charge_id = $2 WHERE id = $1`,
      [checkoutId, chargeId],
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

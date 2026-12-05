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
  const { rows } = await pool.query<{
    amount_cents: number;
    status: string;
  }>('SELECT amount_cents, status FROM lab.checkouts WHERE id = $1', [
    checkoutId,
  ]);

  if (rows[0].status === 'paid') {
    return 'already_paid';
  }

  const chargeId = await charge(checkoutId, rows[0].amount_cents);

  const { rowCount } = await pool.query(
    `UPDATE lab.checkouts SET status = 'paid', charge_id = $2 WHERE id = $1 AND status = 'pending'`,
    [checkoutId, chargeId],
  );

  if (!rowCount) {
    return 'already_paid';
  }

  return 'paid';
}

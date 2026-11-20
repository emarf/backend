import type { Pool } from 'pg';

export type ChargeRequest = {
  orderId: number;
  amountCents: number;
  idempotencyKey: string;
};

export type ChargeResult =
  | { status: 'succeeded'; chargeId: string }
  | { status: 'in_progress' }
  | { status: 'key_reused' };

// The payment provider: takes the money and returns its charge id. Slow, and sometimes it fails.
export type Provider = (amountCents: number) => Promise<string>;

// Task 05. Charge an order exactly once, however many times the client sends the same request.
// - The same key again, after success → the same chargeId, no second charge.
// - The same key while the first call is still at the provider → 'in_progress', no second charge.
// - The same key with another order or amount → 'key_reused', no charge.
// - The provider failed → the error goes up, and a retry with the same key may charge again.
export async function chargeOrder(
  pool: Pool,
  request: ChargeRequest,
  provider: Provider,
  pause: () => Promise<void> = async () => {},
): Promise<ChargeResult> {
  const { orderId, amountCents, idempotencyKey } = request;

  await pause();

  const { rowCount } = await pool.query(
    `INSERT INTO lab.payments (idempotency_key, order_id, amount_cents, status)
    VALUES ($1, $2, $3, 'processing')
    ON CONFLICT (idempotency_key) DO NOTHING`,
    [idempotencyKey, orderId, amountCents],
  );

  if (!rowCount) {
    const existing = await pool.query<{
      order_id: number;
      amount_cents: number;
      status: 'processing' | 'succeeded';
      provider_charge_id: string;
    }>(
      'SELECT order_id, amount_cents, status, provider_charge_id FROM lab.payments WHERE idempotency_key = $1',
      [idempotencyKey],
    );

    if (
      existing.rows[0].order_id !== orderId ||
      existing.rows[0].amount_cents !== amountCents
    ) {
      return { status: 'key_reused' };
    }

    if (existing.rows[0].status === 'processing') {
      return { status: 'in_progress' };
    }

    return {
      status: 'succeeded',
      chargeId: existing.rows[0].provider_charge_id,
    };
  }

  let chargeId: string;
  try {
    chargeId = await provider(amountCents);
  } catch (error) {
    await pool.query(
      `DELETE FROM lab.payments
      WHERE idempotency_key = $1`,
      [idempotencyKey],
    );

    throw error;
  }

  await pool.query(
    `UPDATE lab.payments
    SET status = 'succeeded', provider_charge_id = $2
    WHERE idempotency_key = $1`,
    [idempotencyKey, chargeId],
  );

  return { status: 'succeeded', chargeId };
}

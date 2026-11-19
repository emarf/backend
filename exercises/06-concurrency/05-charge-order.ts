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

  const existing = await pool.query<{ provider_charge_id: string }>(
    'SELECT provider_charge_id FROM lab.payments WHERE idempotency_key = $1',
    [idempotencyKey],
  );
  if (existing.rows.length) {
    return {
      status: 'succeeded',
      chargeId: existing.rows[0].provider_charge_id,
    };
  }

  await pause();

  const chargeId = await provider(amountCents);
  await pool.query(
    `INSERT INTO lab.payments (idempotency_key, order_id, amount_cents, status, provider_charge_id)
     VALUES ($1, $2, $3, 'succeeded', $4)`,
    [idempotencyKey, orderId, amountCents, chargeId],
  );
  return { status: 'succeeded', chargeId };
}

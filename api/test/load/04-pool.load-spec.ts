import { Pool } from 'pg';
import {
  payCheckout,
  type Charge,
} from '../../../exercises/10-load/04-pay-checkout';
import { sleep, timed } from './helpers';

// The provider: 100 ms over the network, idempotent by checkout id
const calls: number[] = [];
const charge: Charge = async (checkoutId) => {
  calls.push(checkoutId);
  await sleep(100);
  return `ch_${checkoutId}`;
};

describe('04 · Holding a connection', () => {
  // A small pool on purpose: a real app has 10–20 connections and hundreds of requests
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  let ids: number[];

  beforeEach(async () => {
    calls.length = 0;
    await pool.query('TRUNCATE lab.checkouts RESTART IDENTITY');
    const { rows } = await pool.query<{ id: number }>(
      'INSERT INTO lab.checkouts (amount_cents) SELECT 1000 FROM generate_series(1, 10) RETURNING id',
    );
    ids = rows.map((r) => r.id);
  });
  afterAll(() => pool.end());

  it('pays every checkout once', async () => {
    const results = await Promise.all(
      ids.map((id) => payCheckout(pool, id, charge)),
    );
    expect(results).toEqual(Array(10).fill('paid'));
    const { rows } = await pool.query(
      'SELECT status, charge_id FROM lab.checkouts ORDER BY id',
    );
    expect(rows).toEqual(
      ids.map((id) => ({ status: 'paid', charge_id: `ch_${id}` })),
    );
  });

  it('does not charge a checkout that is already paid', async () => {
    await payCheckout(pool, ids[0], charge);
    calls.length = 0;
    expect(await payCheckout(pool, ids[0], charge)).toBe('already_paid');
    expect(calls).toEqual([]);
  });

  it('marks a checkout paid once when the same one is paid twice at the same time', async () => {
    const results = await Promise.all([
      payCheckout(pool, ids[0], charge),
      payCheckout(pool, ids[0], charge),
    ]);
    expect(results.sort()).toEqual(['already_paid', 'paid']);
  });

  it('10 payments with 2 connections do not wait for each other', async () => {
    // With a connection held through each charge: 10 / 2 × 100 ms = 500 ms
    const { ms } = await timed(
      Promise.all(ids.map((id) => payCheckout(pool, id, charge))),
    );
    expect(ms).toBeLessThan(300);
  });

  it('other queries get a connection while payments are going on', async () => {
    const payments = Promise.all(
      ids.map((id) => payCheckout(pool, id, charge)),
    );
    await sleep(20); // the payments are at the provider now
    const other = await timed(pool.query('SELECT 1'));
    await payments;
    expect(other.ms).toBeLessThan(60);
  });
});

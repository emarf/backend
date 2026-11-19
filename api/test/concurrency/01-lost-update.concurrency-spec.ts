import { Pool } from 'pg';
import { topUp } from '../../../exercises/06-concurrency/01-top-up';
import { barrier, createPool, resetLab, times, together } from './helpers';

describe('06 · 01 Lost update', () => {
  let db: Pool;

  beforeAll(() => {
    db = createPool();
  });

  afterAll(() => db.end());

  beforeEach(() => resetLab(db));

  const newWallet = async (cents: number): Promise<number> =>
    (
      await db.query(
        'INSERT INTO lab.wallets (user_id, balance_cents) VALUES (1, $1) RETURNING id',
        [cents],
      )
    ).rows[0].id;

  const balance = async (id: number): Promise<number> =>
    (
      await db.query('SELECT balance_cents FROM lab.wallets WHERE id = $1', [
        id,
      ])
    ).rows[0].balance_cents;

  it('one top-up adds the amount and returns the new balance', async () => {
    const id = await newWallet(1000);
    expect(await topUp(db, id, 250)).toBe(1250);
    expect(await balance(id)).toBe(1250);
  });

  it('ten top-ups of 1.00 at the same time: the balance grows by 10.00, none is lost', async () => {
    const id = await newWallet(1000);
    const pause = barrier(10);

    const results = await together(
      times(10, () => () => topUp(db, id, 100, pause)),
    );

    expect(await balance(id)).toBe(2000);
    // Each caller gets the balance right after its own top-up, so all ten are different
    expect([...results].sort((a, b) => a - b)).toEqual(
      times(10, (i) => 1100 + i * 100),
    );
  });
});

import { Pool } from 'pg';
import { transfer } from '../../../exercises/06-concurrency/03-transfer';
import { barrier, createPool, resetLab, times, together } from './helpers';

describe('06 · 03 Deadlock in a transfer', () => {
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

  const balances = async (...ids: number[]): Promise<number[]> => {
    const { rows } = await db.query(
      'SELECT id, balance_cents FROM lab.wallets WHERE id = ANY($1)',
      [ids],
    );
    return ids.map((id) => rows.find((r) => r.id === id).balance_cents);
  };

  it('moves the money from one wallet to the other', async () => {
    const a = await newWallet(1000);
    const b = await newWallet(500);
    expect(await transfer(db, a, b, 300)).toBe('ok');
    expect(await balances(a, b)).toEqual([700, 800]);
  });

  it('not enough money: insufficient_funds, and nothing changes', async () => {
    const a = await newWallet(100);
    const b = await newWallet(500);
    expect(await transfer(db, a, b, 300)).toBe('insufficient_funds');
    expect(await balances(a, b)).toEqual([100, 500]);
  });

  it('A → B and B → A at the same moment: both go through', async () => {
    const a = await newWallet(1000);
    const b = await newWallet(1000);
    const pause = barrier(2);

    const results = await together([
      () => transfer(db, a, b, 100, pause),
      () => transfer(db, b, a, 300, pause),
    ]);

    expect(results).toEqual(['ok', 'ok']);
    expect(await balances(a, b)).toEqual([1200, 800]);
  });

  it('twenty transfers back and forth at once: no deadlock, no money created or lost', async () => {
    const a = await newWallet(5000);
    const b = await newWallet(5000);
    const pause = barrier(20);

    const results = await together(
      times(
        20,
        (i) => () =>
          i % 2
            ? transfer(db, a, b, 100, pause)
            : transfer(db, b, a, 100, pause),
      ),
    );

    expect(results).toEqual(times(20, () => 'ok'));
    expect(await balances(a, b)).toEqual([5000, 5000]);
  });
});

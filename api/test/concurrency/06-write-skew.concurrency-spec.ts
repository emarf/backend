import { Pool } from 'pg';
import { goOffDuty } from '../../../exercises/06-concurrency/06-go-off-duty';
import { barrier, createPool, resetLab, together } from './helpers';

describe('06 · 06 Write skew', () => {
  let db: Pool;

  beforeAll(() => {
    db = createPool();
  });

  afterAll(() => db.end());

  beforeEach(() => resetLab(db));

  // Adds staff on duty at a venue and returns their ids
  const onDuty = async (venueId: number, count: number): Promise<number[]> =>
    (
      await db.query(
        `INSERT INTO lab.venue_staff (venue_id, name, on_duty)
         SELECT $1, 'Staff ' || i, true FROM generate_series(1, $2) AS i
         RETURNING id`,
        [venueId, count],
      )
    ).rows.map((r) => r.id);

  const stillOnDuty = async (venueId: number): Promise<number> =>
    (
      await db.query(
        'SELECT count(*)::int AS n FROM lab.venue_staff WHERE venue_id = $1 AND on_duty',
        [venueId],
      )
    ).rows[0].n;

  it('two on duty, one leaves: off', async () => {
    const [alice] = await onDuty(1, 2);
    expect(await goOffDuty(db, alice)).toBe('off');
    expect(await stillOnDuty(1)).toBe(1);
  });

  it('the only one on duty: last_on_duty, and stays', async () => {
    const [alice] = await onDuty(1, 1);
    expect(await goOffDuty(db, alice)).toBe('last_on_duty');
    expect(await stillOnDuty(1)).toBe(1);
  });

  it('staff of another venue do not count', async () => {
    const [alice] = await onDuty(1, 1);
    await onDuty(2, 3);
    expect(await goOffDuty(db, alice)).toBe('last_on_duty');
  });

  it('two on duty, both ask to leave at the same moment: one leaves, one stays', async () => {
    const staff = await onDuty(1, 2);
    const pause = barrier(2);

    const results = await together(
      staff.map((id) => () => goOffDuty(db, id, pause)),
    );

    expect(results.sort()).toEqual(['last_on_duty', 'off']);
    expect(await stillOnDuty(1)).toBe(1);
  });

  it('three on duty, all three at once: two leave, one stays', async () => {
    const staff = await onDuty(1, 3);
    const pause = barrier(3);

    const results = await together(
      staff.map((id) => () => goOffDuty(db, id, pause)),
    );

    expect(results.sort()).toEqual(['last_on_duty', 'off', 'off']);
    expect(await stillOnDuty(1)).toBe(1);
  });
});

import type { Pool } from 'pg';

// Task 06. A staff member asks to go off duty. Allowed only if somebody else at the same venue
// stays on duty, otherwise 'last_on_duty' and nothing changes.
// It reads, checks and writes inside one transaction, and still, two people at once both leave.
export async function goOffDuty(
  pool: Pool,
  staffId: number,
  pause: () => Promise<void> = async () => {},
): Promise<'off' | 'last_on_duty'> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await attemptGoOffDuty(pool, staffId, pause);
    } catch (error) {
      const isSerializationFailure =
        (error as { code?: string }).code === '40001';
      if (!isSerializationFailure || attempt === 3) throw error;
    }
  }
  throw new Error('unreachable'); // TypeScript wants a return after the loop
}

async function attemptGoOffDuty(
  pool: Pool,
  staffId: number,
  pause: () => Promise<void> = async () => {},
): Promise<'off' | 'last_on_duty'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');

    const { rows } = await client.query<{ on_duty: number }>(
      `SELECT count(*)::int AS on_duty FROM lab.venue_staff
      WHERE on_duty
        AND venue_id = (SELECT venue_id FROM lab.venue_staff WHERE id = $1)`,
      [staffId],
    );

    await pause();

    if (rows[0].on_duty <= 1) {
      await client.query('ROLLBACK');
      return 'last_on_duty';
    }

    await client.query(
      'UPDATE lab.venue_staff SET on_duty = false WHERE id = $1',
      [staffId],
    );
    await client.query('COMMIT');
    return 'off';
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

import type { Pool } from 'pg';

// Task 06. A staff member asks to go off duty. Allowed only if somebody else at the same venue
// stays on duty, otherwise 'last_on_duty' and nothing changes.
// It reads, checks and writes inside one transaction, and still, two people at once both leave.
export async function goOffDuty(
  pool: Pool,
  staffId: number,
  pause: () => Promise<void> = async () => {},
): Promise<'off' | 'last_on_duty'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `
      SELECT 1 FROM venues
      WHERE id = (SELECT venue_id FROM lab.venue_staff WHERE id = $1)
      FOR UPDATE
      `,
      [staffId],
    );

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

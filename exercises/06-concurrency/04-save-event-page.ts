import type { Pool } from 'pg';

export type SaveResult =
  | { status: 'saved'; version: number }
  | { status: 'conflict' }
  | { status: 'not_found' };

// Task 04. An admin opened the page at `expectedVersion`, edited it and presses Save.
// If somebody saved in between, the page is no longer at that version: 'conflict', nothing changes.
// Otherwise save it and return the new version.
export async function saveEventPage(
  pool: Pool,
  eventId: number,
  description: string,
  expectedVersion: number,
  pause: () => Promise<void> = async () => {},
): Promise<SaveResult> {
  await pause();

  const result = await pool.query<{ version: number }>(
    `UPDATE lab.event_pages SET description = $2, version = version + 1
    WHERE event_id = $1 AND version = $3
    RETURNING version`,
    [eventId, description, expectedVersion],
  );

  if (result.rowCount) {
    return { status: 'saved', version: result.rows[0].version };
  }

  const { rows } = await pool.query<{ version: number }>(
    'SELECT version FROM lab.event_pages WHERE event_id = $1',
    [eventId],
  );

  if (!rows.length) {
    return { status: 'not_found' };
  }

  return { status: 'conflict' };
}

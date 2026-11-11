import type { Pool } from 'pg';

export type SearchRow = { id: number; title: string; starts_at: Date };

// Task 04. Events whose title contains `q` (case-insensitive), sorted by `sort`:
// 'title', '-title', 'starts_at' or '-starts_at' ('-' means descending), ties by id.
// Any other `sort` → throw an Error without sending anything to the database.
export async function searchEvents(
  db: Pool,
  q: string,
  sort: string,
): Promise<SearchRow[]> {
  throw new Error('Not implemented');
}

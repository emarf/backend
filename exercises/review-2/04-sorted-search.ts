import type { Pool } from 'pg';

export type SearchRow = { id: number; title: string; starts_at: Date };

const ALLOW_SORT: Record<string, string> = {
  title: 'title ASC',
  '-title': 'title DESC',
  starts_at: 'starts_at ASC',
  '-starts_at': 'starts_at DESC',
};

const parseSort = (sort: string) => {
  if (!Object.hasOwn(ALLOW_SORT, sort)) {
    throw new Error(`Unknown sort: ${sort}`);
  }

  return ALLOW_SORT[sort];
};
// Task 04. Events whose title contains `q` (case-insensitive), sorted by `sort`:
// 'title', '-title', 'starts_at' or '-starts_at' ('-' means descending), ties by id.
// Any other `sort` → throw an Error without sending anything to the database.
export async function searchEvents(
  db: Pool,
  q: string,
  sort: string,
): Promise<SearchRow[]> {
  const parsedSort = parseSort(sort);

  const { rows } = await db.query(
    `
  select id, title, starts_at
    from events
    where title ilike $1 
    order by ${parsedSort}, id
    `,
    [`%${q}%`],
  );

  return rows;
}

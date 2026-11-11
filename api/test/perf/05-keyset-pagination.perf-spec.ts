import { Pool } from 'pg';
import {
  describePlan,
  expectNoSeqScan,
  expectNoSort,
  planNodes,
  readTaskSql,
} from './helpers';

const PAGE = 20;
const FIRST_PAGE = ['-infinity', 0];

describe('05 · 05 Pagination without OFFSET', () => {
  let db: Pool;
  let sql: string;

  beforeAll(() => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
    sql = readTaskSql('05-events-after.sql');
  });

  afterAll(() => db.end());

  // What OFFSET pagination returns for the same position: the reference answer
  const offsetPage = async (offset: number) =>
    (
      await db.query(
        'SELECT id FROM events ORDER BY starts_at, id OFFSET $1 LIMIT $2',
        [offset, PAGE],
      )
    ).rows.map((r) => r.id);

  const keysetPage = async (cursor: unknown[]) =>
    (await db.query(sql, cursor)).rows;

  it('the first page is the first 20 events by starts_at, then id', async () => {
    const rows = await keysetPage(FIRST_PAGE);
    expect(rows.map((r) => r.id)).toEqual(await offsetPage(0));
    expect(Object.keys(rows[0]).sort()).toEqual(['id', 'starts_at', 'title']);
  });

  it('the next page starts right after the last row of the previous one', async () => {
    const first = await keysetPage(FIRST_PAGE);
    const last = first[first.length - 1];
    const second = await keysetPage([last.starts_at, last.id]);
    expect(second.map((r) => r.id)).toEqual(await offsetPage(PAGE));
  });

  it('two events at the same time: none is skipped or shown twice', async () => {
    // A row whose starts_at equals the starts_at of the next row
    const { rows } = await db.query(`
      SELECT n, starts_at, id FROM (
        SELECT row_number() OVER w - 1 AS n, starts_at, id,
               lead(starts_at) OVER w AS next_starts_at
        FROM events WINDOW w AS (ORDER BY starts_at, id)
      ) t
      WHERE starts_at = next_starts_at AND n > 30000
      LIMIT 1`);
    const tie = rows[0];
    const page = await keysetPage([tie.starts_at, tie.id]);
    expect(page.map((r) => r.id)).toEqual(await offsetPage(Number(tie.n) + 1));
  });

  it('a deep page reads about 20 rows, not 30 000', async () => {
    const { rows } = await db.query(
      'SELECT starts_at, id FROM events ORDER BY starts_at, id OFFSET 30000 LIMIT 1',
    );
    const cursor = [rows[0].starts_at, rows[0].id];
    const nodes = await planNodes(db, sql, cursor, true);
    expectNoSeqScan(nodes, 'events');
    expectNoSort(nodes);
    const read = Math.max(
      ...nodes
        .filter((n) => n['Node Type'].includes('Scan'))
        .map((n) => n['Actual Rows'] ?? 0),
    );
    if (read > PAGE + 1) {
      throw new Error(
        `A scan returned ${read} rows for a page of ${PAGE}.\nPlan: ${describePlan(nodes)}`,
      );
    }
  });
});

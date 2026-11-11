import { Pool } from 'pg';
import {
  describePlan,
  expectNoSeqScan,
  indexDef,
  planNodes,
  readTaskSql,
  usedIndexes,
} from './helpers';

const DAY = '2025-03-10';

describe('05 · 03 A query that cannot use its index', () => {
  let db: Pool;
  let sql: string;

  beforeAll(() => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
    sql = readTaskSql('03-orders-on-day.sql');
  });

  afterAll(() => db.end());

  it('returns exactly the orders created on that day (UTC), ordered by id', async () => {
    const expected = await db.query(
      `SELECT id FROM orders
       WHERE created_at >= $1::date AT TIME ZONE 'UTC'
         AND created_at < ($1::date + 1) AT TIME ZONE 'UTC'
       ORDER BY id`,
      [DAY],
    );
    const actual = await db.query(sql, [DAY]);
    expect(actual.rows.map((r) => r.id)).toEqual(
      expected.rows.map((r) => r.id),
    );
    expect(actual.rows.length).toBeGreaterThan(100);
  });

  it('does not read the whole orders table', async () => {
    expectNoSeqScan(await planNodes(db, sql, [DAY]), 'orders');
  });

  it('uses a plain index on created_at, not an index on an expression', async () => {
    const nodes = await planNodes(db, sql, [DAY]);
    const defs = await Promise.all(
      usedIndexes(nodes).map((i) => indexDef(db, i)),
    );
    if (!defs.some((d) => /\(created_at( DESC)?\)/.test(d))) {
      throw new Error(
        `Expected an index on (created_at). The plan uses: ${defs.join('; ') || 'no index'}\nPlan: ${describePlan(nodes)}`,
      );
    }
  });
});

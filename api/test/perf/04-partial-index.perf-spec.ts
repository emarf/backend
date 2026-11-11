import { Pool } from 'pg';
import {
  describePlan,
  expectNoSeqScan,
  indexDef,
  planNodes,
  usedIndexes,
} from './helpers';

// A cleanup job: the oldest pending orders, to cancel the ones nobody paid for
const QUERY = `
  SELECT id, created_at FROM orders
  WHERE status = 'pending'
  ORDER BY created_at
  LIMIT 100`;

describe('05 · 04 An index for 5% of the rows', () => {
  let db: Pool;

  beforeAll(() => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
  });

  afterAll(() => db.end());

  it('does not read the whole orders table', async () => {
    expectNoSeqScan(await planNodes(db, QUERY), 'orders');
  });

  it('uses a partial index that only holds pending orders', async () => {
    const nodes = await planNodes(db, QUERY);
    const defs = await Promise.all(
      usedIndexes(nodes).map((i) => indexDef(db, i)),
    );
    if (!defs.some((d) => /WHERE .*status.*'pending'/.test(d))) {
      throw new Error(
        `Expected an index with WHERE status = 'pending'. The plan uses: ${defs.join('; ') || 'no index'}\nPlan: ${describePlan(nodes)}`,
      );
    }
  });
});

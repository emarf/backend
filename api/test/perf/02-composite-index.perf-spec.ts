import { Pool } from 'pg';
import {
  describePlan,
  expectNoSeqScan,
  expectNoSort,
  indexDef,
  planNodes,
  usedIndexes,
} from './helpers';

// The query behind GET /events?category=concert&from=...&to=..., first page
const QUERY = `
  SELECT id, title, starts_at FROM events
  WHERE category = $1 AND starts_at >= $2 AND starts_at < $3
  ORDER BY starts_at
  LIMIT 20`;
const PARAMS = ['concert', '2025-03-01T00:00:00Z', '2025-04-01T00:00:00Z'];

describe('05 · 02 One index for a filter and a sort', () => {
  let db: Pool;

  beforeAll(() => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
  });

  afterAll(() => db.end());

  it('does not read the whole events table', async () => {
    expectNoSeqScan(await planNodes(db, QUERY, PARAMS), 'events');
  });

  it('gets the rows already sorted from the index, no Sort step', async () => {
    expectNoSort(await planNodes(db, QUERY, PARAMS));
  });

  it('uses an index that starts with the equality column', async () => {
    const nodes = await planNodes(db, QUERY, PARAMS);
    const [index] = usedIndexes(nodes);
    expect(index).toBeDefined();
    const def = await indexDef(db, index);
    if (!/\(category, starts_at/.test(def)) {
      throw new Error(
        `The plan uses ${def}\nWhich column should come first, and why?\nPlan: ${describePlan(nodes)}`,
      );
    }
  });
});

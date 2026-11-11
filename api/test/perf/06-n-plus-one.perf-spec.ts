import { Pool } from 'pg';
import { loadPrismaModule } from '../schema/helpers';
import { venueReport } from '../../../exercises/05-performance/06-venue-report';

describe('05 · 06 The N+1 problem', () => {
  let db: Pool;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let prisma: any;
  let queries: string[] = [];

  beforeAll(() => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
    const { PrismaClient } = loadPrismaModule();
    const { PrismaPg } = require('@prisma/adapter-pg');
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
      log: [{ emit: 'event', level: 'query' }],
    });
    prisma.$on('query', (e: { query: string }) => queries.push(e.query));
  });

  afterAll(async () => {
    await db.end();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    queries = [];
  });

  it('returns the first 50 events of the venue with the number of tickets sold', async () => {
    const expected = await db.query(`
      SELECT e.id, e.title, count(t.id)::int AS "ticketsSold"
      FROM (SELECT id, title, starts_at FROM events
            WHERE venue_id = 1 ORDER BY starts_at, id LIMIT 50) e
      LEFT JOIN tickets t ON t.event_id = e.id
      GROUP BY e.id, e.title, e.starts_at
      ORDER BY e.starts_at, e.id`);
    expect(await venueReport(prisma, 1)).toEqual(expected.rows);
  });

  it('sends at most 2 queries to the database, not 1 + 50', async () => {
    await venueReport(prisma, 1);
    if (queries.length > 2) {
      throw new Error(
        `venueReport sent ${queries.length} queries:\n${queries.slice(0, 4).join('\n')}\n...`,
      );
    }
  });
});

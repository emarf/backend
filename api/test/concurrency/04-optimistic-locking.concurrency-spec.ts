import { Pool } from 'pg';
import { saveEventPage } from '../../../exercises/06-concurrency/04-save-event-page';
import { barrier, createPool, resetLab, together } from './helpers';

const EVENT = 1;

describe('06 · 04 Optimistic locking', () => {
  let db: Pool;

  beforeAll(() => {
    db = createPool();
  });

  afterAll(() => db.end());

  beforeEach(async () => {
    await resetLab(db);
    await db.query(
      "INSERT INTO lab.event_pages (event_id, description, version) VALUES ($1, 'Original', 1)",
      [EVENT],
    );
  });

  const page = async () =>
    (
      await db.query(
        'SELECT description, version FROM lab.event_pages WHERE event_id = $1',
        [EVENT],
      )
    ).rows[0];

  it('saves at the current version and returns the next one', async () => {
    expect(await saveEventPage(db, EVENT, 'Doors at 18:00', 1)).toEqual({
      status: 'saved',
      version: 2,
    });
    expect(await page()).toEqual({ description: 'Doors at 18:00', version: 2 });
  });

  it('an old version: conflict, and the page stays as it was', async () => {
    await saveEventPage(db, EVENT, 'First edit', 1);
    expect(await saveEventPage(db, EVENT, 'Edit from an old tab', 1)).toEqual({
      status: 'conflict',
    });
    expect(await page()).toEqual({ description: 'First edit', version: 2 });
  });

  it('a page that does not exist: not_found', async () => {
    expect(await saveEventPage(db, 2, 'Anything', 1)).toEqual({
      status: 'not_found',
    });
  });

  it('two admins opened version 1 and press Save at the same moment: one saves, one gets a conflict', async () => {
    const pause = barrier(2);

    const results = await together([
      () => saveEventPage(db, EVENT, 'Alice was here', 1, pause),
      () => saveEventPage(db, EVENT, 'Bob was here', 1, pause),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual(['conflict', 'saved']);
    const winner =
      results[0].status === 'saved' ? 'Alice was here' : 'Bob was here';
    expect(await page()).toEqual({ description: winner, version: 2 });
  });
});

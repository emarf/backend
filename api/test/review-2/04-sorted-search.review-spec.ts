import { Pool } from 'pg';
import { searchEvents } from '../../../exercises/review-2/04-sorted-search';

describe('Review 2 · 04 Sorting without SQL injection', () => {
  let db: Pool;

  beforeAll(() => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
  });

  afterAll(() => db.end());

  const expected = async (orderBy: string) =>
    (
      await db.query(
        `SELECT id, title, starts_at FROM events WHERE title ILIKE '%a%' ORDER BY ${orderBy}, id`,
      )
    ).rows;

  it.each([
    ['title', 'title ASC'],
    ['-title', 'title DESC'],
    ['starts_at', 'starts_at ASC'],
    ['-starts_at', 'starts_at DESC'],
  ])('sort=%s sorts by %s (ties by id)', async (sort, orderBy) => {
    expect(await searchEvents(db, 'a', sort)).toEqual(await expected(orderBy));
  });

  it('a quote in q is just a character', async () => {
    await expect(searchEvents(db, "O'Brien", 'title')).resolves.toEqual([]);
  });

  it.each([
    ['a column that is not allowed', 'password_hash'],
    ['an expression', '(SELECT 1)'],
    ['two sorts glued together', 'title, id'],
    ['a direction glued on', 'title desc'],
    ['an empty string', ''],
  ])(
    'refuses %s with an error, before it reaches the database',
    async (_, sort) => {
      const spy = jest.spyOn(db, 'query');
      await expect(searchEvents(db, 'a', sort)).rejects.toThrow();
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    },
  );
});

import { Pool } from 'pg';
import { relayOutbox } from '../../../exercises/08-kafka/03-relay-outbox';
import {
  barrier,
  createPool,
  fakePublisher,
  resetLab,
  together,
} from './helpers';

describe('08 · 03 The outbox relay', () => {
  let db: Pool;

  beforeAll(() => {
    db = createPool();
  });

  beforeEach(() => resetLab(db));

  afterAll(() => db.end());

  const addRows = async (n: number) => {
    for (let i = 1; i <= n; i += 1) {
      await db.query(
        'INSERT INTO lab.outbox (topic, key, payload) VALUES ($1, $2, $3)',
        ['order.paid', String(i), { n: i }],
      );
    }
  };

  const unsent = async () =>
    Number(
      (await db.query('SELECT count(*) FROM lab.outbox WHERE sent_at IS NULL'))
        .rows[0].count,
    );

  it('sends every unsent row oldest first, marks them sent, and returns the count', async () => {
    await addRows(3);
    const { publisher, sent } = fakePublisher();

    expect(await relayOutbox(db, publisher)).toBe(3);

    expect(sent).toEqual(
      [1, 2, 3].map((n) => ({
        topic: 'order.paid',
        key: String(n),
        value: JSON.stringify({ n }),
      })),
    );
    expect(await unsent()).toBe(0);
  });

  it('a second run has nothing to send', async () => {
    await addRows(3);
    const { publisher, sent } = fakePublisher();
    await relayOutbox(db, publisher);

    expect(await relayOutbox(db, publisher)).toBe(0);
    expect(sent).toHaveLength(3);
  });

  it('takes at most batchSize rows, the oldest ones', async () => {
    await addRows(5);
    const { publisher, sent } = fakePublisher();

    expect(await relayOutbox(db, publisher, 2)).toBe(2);

    expect(sent.map((m) => m.key)).toEqual(['1', '2']);
    expect(await unsent()).toBe(3);
  });

  it('Kafka fails: the error comes out and every row stays unsent', async () => {
    await addRows(3);

    await expect(
      relayOutbox(db, fakePublisher({ fail: true }).publisher),
    ).rejects.toThrow('Kafka is down');

    expect(await unsent()).toBe(3);
  });

  it('two relays at once: every row goes out exactly once', async () => {
    await addRows(3);
    const { publisher, sent } = fakePublisher({ delayMs: 50 });
    const pause = barrier(2);

    const counts = await together([
      () => relayOutbox(db, publisher, 100, pause),
      () => relayOutbox(db, publisher, 100, pause),
    ]);

    expect(counts[0] + counts[1]).toBe(3);
    expect(sent.map((m) => m.key).sort()).toEqual(['1', '2', '3']);
    expect(await unsent()).toBe(0);
  });
});

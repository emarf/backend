import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  createKafka,
  type OrderPaid,
  type Publisher,
} from '../../../exercises/08-kafka/kafka';

export { barrier, times, together } from '../concurrency/helpers';

export const createPool = () =>
  new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });

export const kafka = createKafka(process.env.KAFKA_BROKERS!.split(','));

export const resetLab = (db: Pool) =>
  db.query(
    'TRUNCATE lab.outbox, lab.processed_events, lab.emails RESTART IDENTITY',
  );

// A fresh topic with three partitions per test, so tests never read each other's messages
export async function newTopic(): Promise<string> {
  const topic = `test-${randomUUID()}`;
  const admin = kafka.admin();
  await admin.connect();
  await admin.createTopics({ topics: [{ topic, numPartitions: 3 }] });
  await admin.disconnect();
  return topic;
}

// How many messages each partition of `topic` holds
export async function messagesPerPartition(topic: string): Promise<number[]> {
  const admin = kafka.admin();
  await admin.connect();
  const offsets = await admin.fetchTopicOffsets(topic);
  await admin.disconnect();
  return offsets
    .sort((a, b) => a.partition - b.partition)
    .map((p) => Number(p.high) - Number(p.low));
}

export type Sent = { topic: string; key: string | null; value: string };

// A Publisher that keeps what it was given; `fail` makes every send throw, `delayMs` makes it slow
export function fakePublisher(
  options: { fail?: boolean; delayMs?: number } = {},
) {
  const sent: Sent[] = [];
  const publisher: Publisher = {
    send: async (record) => {
      if (options.delayMs) await sleep(options.delayMs);
      if (options.fail) throw new Error('Kafka is down');
      for (const m of record.messages) {
        sent.push({
          topic: record.topic,
          key: m.key == null ? null : String(m.key),
          value: String(m.value),
        });
      }
      return [];
    },
  };
  return { publisher, sent };
}

export async function newOrder(db: Pool, status = 'pending'): Promise<number> {
  const { rows } = await db.query(
    `INSERT INTO orders (user_id, status, created_at, paid_at)
    VALUES (1, $1, now(), CASE WHEN $1 = 'paid' THEN now() END) RETURNING id`,
    [status],
  );
  return rows[0].id;
}

export const orderPaid = (orderId: number): OrderPaid => ({
  eventId: randomUUID(),
  orderId,
  userId: 1,
  paidAt: new Date().toISOString(),
});

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function waitFor(check: () => boolean, timeoutMs = 20000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) return;
    await sleep(100);
  }
}

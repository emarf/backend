import { randomUUID } from 'node:crypto';
import { startWorker } from '../../../exercises/08-kafka/05-start-worker';
import type { Consumer, OrderPaid } from '../../../exercises/08-kafka/kafka';
import { kafka, newTopic, orderPaid, waitFor } from './helpers';

describe('08 · 05 At-least-once worker', () => {
  const producer = kafka.producer();
  let worker: Consumer | undefined;

  beforeAll(() => producer.connect());

  afterEach(async () => {
    await worker?.disconnect();
    worker = undefined;
  });

  afterAll(() => producer.disconnect());

  const publish = (topic: string, events: OrderPaid[]) =>
    producer.send({
      topic,
      messages: events.map((e) => ({
        key: String(e.orderId),
        value: JSON.stringify(e),
      })),
    });

  it('a new group handles the events that were sent before it started', async () => {
    const topic = await newTopic();
    const events = [orderPaid(1), orderPaid(2), orderPaid(3)];
    await publish(topic, events);
    const handled = new Set<string>();

    worker = await startWorker(kafka, `g-${randomUUID()}`, topic, async (e) => {
      handled.add(e.eventId);
    });
    await waitFor(() => handled.size === 3);

    expect([...handled].sort()).toEqual(events.map((e) => e.eventId).sort());
  });

  it('handle throws once: the event is handled again, not skipped', async () => {
    const topic = await newTopic();
    const event = orderPaid(1);
    await publish(topic, [event]);
    let attempts = 0;
    let done = false;

    worker = await startWorker(kafka, `g-${randomUUID()}`, topic, async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('the mail server is down');
      done = true;
    });
    await waitFor(() => done);

    expect(attempts).toBe(2);
    expect(done).toBe(true);
  });
});

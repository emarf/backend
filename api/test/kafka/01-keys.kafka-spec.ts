import { publishOrderEvent } from '../../../exercises/08-kafka/01-publish';
import {
  fakePublisher,
  kafka,
  messagesPerPartition,
  newTopic,
} from './helpers';

describe('08 · 01 Keys and partitions', () => {
  const producer = kafka.producer();

  beforeAll(() => producer.connect());
  afterAll(() => producer.disconnect());

  it('sends the event as JSON, keyed by the order id', async () => {
    const { publisher, sent } = fakePublisher();

    await publishOrderEvent(publisher, 'orders', { orderId: 7, type: 'paid' });

    expect(sent).toHaveLength(1);
    expect(sent[0].key).toBe('7');
    expect(JSON.parse(sent[0].value)).toEqual({ orderId: 7, type: 'paid' });
  });

  it('twenty events of one order all land in one partition, so they stay in order', async () => {
    const topic = await newTopic();
    const types = ['created', 'paid', 'refunded'] as const;

    for (let i = 0; i < 20; i += 1) {
      await publishOrderEvent(producer, topic, {
        orderId: 7,
        type: types[i % 3],
      });
    }

    const counts = await messagesPerPartition(topic);
    expect(counts.filter((n) => n > 0)).toEqual([20]);
  });

  it('events of thirty different orders spread over every partition', async () => {
    const topic = await newTopic();

    for (let orderId = 1; orderId <= 30; orderId += 1) {
      await publishOrderEvent(producer, topic, { orderId, type: 'created' });
    }

    const counts = await messagesPerPartition(topic);
    expect(counts.every((n) => n > 0)).toBe(true);
  });
});

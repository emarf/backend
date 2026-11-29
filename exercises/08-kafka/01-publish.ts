import type { Publisher } from './kafka';

export type OrderEvent = {
  orderId: number;
  type: 'created' | 'paid' | 'refunded';
};

// Task 01. Publish one event about an order to `topic`, as a JSON string.
// Every consumer must see the events of one order in the order they were sent: `created`
// before `paid` before `refunded`. Events of different orders do not need any order between them,
// and they should spread over all partitions, so that several consumers can share the work.
export async function publishOrderEvent(
  producer: Publisher,
  topic: string,
  event: OrderEvent,
): Promise<void> {
  await producer.send({
    topic,
    messages: [{ key: String(event.orderId), value: JSON.stringify(event) }],
  });
}

import type { Consumer, Kafka, OrderPaid } from './kafka';

// Task 05. Start a worker in consumer group `groupId`: read OrderPaid events from `topic` and
// call `handle` for each one. A worker of a brand-new group must also handle the events that
// were sent before it started. If `handle` throws, the event is not done: it must be handled
// again, not skipped. Return the running consumer, so the caller can stop it.
export async function startWorker(
  kafka: Kafka,
  groupId: string,
  topic: string,
  handle: (event: OrderPaid) => Promise<unknown>,
): Promise<Consumer> {
  const consumer = kafka.consumer({
    kafkaJS: { groupId, fromBeginning: true },
  });
  await consumer.connect();
  await consumer.subscribe({ topics: [topic] });

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        await handle(JSON.parse(message.value!.toString()) as OrderPaid);
      } catch (error) {
        console.error('Could not handle an event', error);
        throw error;
      }
    },
  });
  return consumer;
}

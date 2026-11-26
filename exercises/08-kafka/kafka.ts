import { KafkaJS } from '@confluentinc/kafka-javascript';

export const createKafka = (brokers = ['localhost:9092']) =>
  new KafkaJS.Kafka({
    kafkaJS: { brokers, logLevel: KafkaJS.logLevel.NOTHING },
  });

export type Kafka = KafkaJS.Kafka;
export type Consumer = KafkaJS.Consumer;

// Everything that sends gets only `send`, so a test can hand in a producer that fails on purpose
export type Publisher = Pick<KafkaJS.Producer, 'send'>;

export const ORDER_PAID_TOPIC = 'order.paid';

// The event every task is about. `eventId` is unique per event, `orderId` per order
export type OrderPaid = {
  eventId: string;
  orderId: number;
  userId: number;
  paidAt: string;
};

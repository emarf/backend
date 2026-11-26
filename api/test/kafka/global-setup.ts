import labSetup from '../concurrency/global-setup';
import { createKafka } from '../../../exercises/08-kafka/kafka';

// The test database with the lab tables (module 6 setup), plus a check that Kafka is up
export default async function globalSetup(): Promise<void> {
  await labSetup();
  const admin = createKafka().admin();
  const down = new Error(
    'Cannot reach Kafka on localhost:9092. Is it running? Try: pnpm db:up',
  );
  try {
    await Promise.race([
      admin.connect().then(() => admin.listTopics()),
      new Promise((_, reject) => setTimeout(() => reject(down), 10000)),
    ]);
  } finally {
    await admin.disconnect().catch(() => {});
  }
}

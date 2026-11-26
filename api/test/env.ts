// The app under test talks to a separate database, so tests never touch your working data
process.env.DATABASE_URL = 'postgres://app:app@localhost:5432/tickets_test';
process.env.JWT_SECRET = 'test-secret';
// Redis database 1, so tests never touch the keys in your working database 0
process.env.REDIS_URL = 'redis://localhost:6379/1';
process.env.KAFKA_BROKERS = 'localhost:9092';

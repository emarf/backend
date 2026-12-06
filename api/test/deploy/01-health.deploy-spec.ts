import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/app.setup';

// The app, optionally with a pool that points at a database that is down
async function createApp(pool?: Pool): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (pool) builder = builder.overrideProvider(Pool).useValue(pool);
  const app = (await builder.compile()).createNestApplication();
  setupApp(app);
  await app.init();
  return app;
}

describe('01 · Liveness and readiness', () => {
  describe('the database is up', () => {
    let app: INestApplication;
    beforeAll(async () => (app = await createApp()));
    afterAll(() => app.close());

    it('GET /health says the process is alive', () =>
      request(app.getHttpServer()).get('/health').expect(200));

    it('GET /health/ready says it can serve traffic', () =>
      request(app.getHttpServer()).get('/health/ready').expect(200));
  });

  describe('the database is down', () => {
    let app: INestApplication;
    beforeAll(
      async () =>
        (app = await createApp(
          new Pool({
            connectionString: 'postgres://app:app@127.0.0.1:1/tickets', // nothing listens there
            connectionTimeoutMillis: 500,
          }),
        )),
    );
    afterAll(() => app.close());

    it('GET /health is still 200: restarting the API will not fix the database', () =>
      request(app.getHttpServer()).get('/health').expect(200));

    it('GET /health/ready is 503: send no traffic here for now', () =>
      request(app.getHttpServer()).get('/health/ready').expect(503));
  });
});

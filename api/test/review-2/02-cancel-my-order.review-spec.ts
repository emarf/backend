import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createTestApp, createTestDb } from '../utils';
import { loggedIn } from '../auth/utils';

describe('Review 2 · 02 Cancel my order', () => {
  let app: INestApplication;
  let db: Pool;

  beforeAll(async () => {
    app = await createTestApp();
    db = createTestDb();
  });

  afterAll(async () => {
    await app.close();
    await db.end();
  });

  async function orderOf(userId: number, status = 'pending'): Promise<number> {
    const res = await db.query(
      'INSERT INTO orders (user_id, status, created_at, paid_at) VALUES ($1, $2, now(), $3) RETURNING id',
      [userId, status, status === 'paid' ? new Date() : null],
    );
    return res.rows[0].id;
  }

  const statusOf = async (id: number) =>
    (await db.query('SELECT status FROM orders WHERE id = $1', [id])).rows[0]
      .status;

  it('401 without a session', async () => {
    const id = await orderOf(1);
    await request(app.getHttpServer())
      .post(`/me/orders/${id}/cancel`)
      .expect(401);
    expect(await statusOf(id)).toBe('pending');
  });

  it('204 for my pending order, and it is cancelled', async () => {
    const { user, agent } = await loggedIn(app);
    const id = await orderOf(user.id);
    await agent.post(`/me/orders/${id}/cancel`).expect(204);
    expect(await statusOf(id)).toBe('cancelled');
  });

  it("404 for someone else's order, and it stays pending", async () => {
    const { agent } = await loggedIn(app);
    const id = await orderOf(1);
    await agent.post(`/me/orders/${id}/cancel`).expect(404);
    expect(await statusOf(id)).toBe('pending');
  });

  it('404 for an order that does not exist', async () => {
    const { agent } = await loggedIn(app);
    await agent.post('/me/orders/999999/cancel').expect(404);
  });

  it('409 for my order that is already paid, and it stays paid', async () => {
    const { user, agent } = await loggedIn(app);
    const id = await orderOf(user.id, 'paid');
    await agent.post(`/me/orders/${id}/cancel`).expect(409);
    expect(await statusOf(id)).toBe('paid');
  });

  it('two cancels at the same time: one 204, one 409', async () => {
    const { user, agent } = await loggedIn(app);
    const id = await orderOf(user.id);
    const results = await Promise.all([
      agent.post(`/me/orders/${id}/cancel`),
      agent.post(`/me/orders/${id}/cancel`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
  });
});

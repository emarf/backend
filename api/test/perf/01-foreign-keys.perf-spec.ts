import { Pool } from 'pg';
import { expectNoSeqScan, planNodes } from './helpers';

describe('05 · 01 Foreign keys have no index', () => {
  let db: Pool;
  let userId: number;
  let orderId: number;

  beforeAll(async () => {
    db = new Pool({ connectionString: process.env.DATABASE_URL });
    const user = await db.query(
      "SELECT id FROM users WHERE email = 'bulk5000@mail.test'",
    );
    userId = user.rows[0].id;
    const ticket = await db.query(
      'SELECT order_id FROM tickets ORDER BY id DESC LIMIT 1',
    );
    orderId = ticket.rows[0].order_id;
  });

  afterAll(() => db.end());

  it("a user's orders (GET /me/orders) do not read the whole orders table", async () => {
    const nodes = await planNodes(
      db,
      'SELECT id, status, created_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC',
      [userId],
    );
    expectNoSeqScan(nodes, 'orders');
  });

  it("an order's tickets do not read the whole tickets table", async () => {
    const nodes = await planNodes(
      db,
      'SELECT id, event_id, seat_no, price FROM tickets WHERE order_id = $1',
      [orderId],
    );
    expectNoSeqScan(nodes, 'tickets');
  });
});

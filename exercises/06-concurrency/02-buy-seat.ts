import type { Pool } from 'pg';

// Task 02. Put seat `seatNo` of event `eventId` into order `orderId`, at the event's base price.
// 'taken' when somebody already has that seat. Never throw because of a busy seat.
export async function buySeat(
  pool: Pool,
  orderId: number,
  eventId: number,
  seatNo: number,
  pause: () => Promise<void> = async () => {},
): Promise<'ok' | 'taken'> {
  await pause();

  const { rowCount } = await pool.query(
    `INSERT INTO tickets (order_id, event_id, seat_no, price)
    SELECT $1, id, $3, base_price FROM events WHERE id = $2
    ON CONFLICT (event_id, seat_no) DO NOTHING`,
    [orderId, eventId, seatNo],
  );

  if (!rowCount) {
    return 'taken';
  }

  return 'ok';
}

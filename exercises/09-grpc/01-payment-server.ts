import { randomUUID } from 'node:crypto';
import { grpc, type ChargeHandler } from './grpc';

export type Order = { amountCents: number; status: 'pending' | 'paid' };

// Task 01. The payment service's Charge handler. It charges a pending order once and returns a
// payment id; the same idempotency key always gets the same payment id back. Every request it
// refuses must tell the caller what went wrong, with the gRPC status code that fits:
// no idempotency key or a wrong amount, an unknown order, an order that is not pending.
export function createChargeHandler(orders: Map<number, Order>): ChargeHandler {
  const payments = new Map<string, string>(); // idempotency key → payment id

  return (call, callback) => {
    const { idempotencyKey, orderId, amountCents } = call.request;

    if (!idempotencyKey) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: 'idempotency_key is required',
      });
    }

    const done = payments.get(idempotencyKey);
    if (done) return callback(null, { paymentId: done });

    const order = orders.get(orderId);
    if (!order)
      return callback({
        code: grpc.status.NOT_FOUND,
        details: `order ${orderId} not found`,
      });
    if (order.status !== 'pending') {
      return callback({
        code: grpc.status.FAILED_PRECONDITION,
        details: `order ${orderId} is already paid`,
      });
    }
    if (amountCents !== order.amountCents) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: `amount must be ${order.amountCents}`,
      });
    }

    order.status = 'paid';
    const paymentId = randomUUID();
    payments.set(idempotencyKey, paymentId);
    callback(null, { paymentId });
  };
}

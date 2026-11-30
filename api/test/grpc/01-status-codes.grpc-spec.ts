import { randomUUID } from 'node:crypto';
import {
  createChargeHandler,
  type Order,
} from '../../../exercises/09-grpc/01-payment-server';
import { call, errorOf, grpc, startService, type Service } from './helpers';

describe('09 · 01 Status codes', () => {
  let orders: Map<number, Order>;
  let service: Service;

  beforeEach(async () => {
    orders = new Map([
      [1, { amountCents: 5000, status: 'pending' }],
      [2, { amountCents: 3000, status: 'paid' }],
    ]);
    service = await startService(createChargeHandler(orders));
  });

  afterEach(() => service.close());

  const charge = (
    orderId: number,
    amountCents: number,
    idempotencyKey: string = randomUUID(),
  ) => call(service.client, { idempotencyKey, orderId, amountCents });

  it('charges a pending order and returns a payment id', async () => {
    const reply = await charge(1, 5000);

    expect(reply.paymentId).toEqual(expect.any(String));
    expect(reply.paymentId).not.toBe('');
    expect(orders.get(1)!.status).toBe('paid');
  });

  it('the same idempotency key twice: the same payment id, one charge', async () => {
    const key = randomUUID();
    const first = await charge(1, 5000, key);
    const second = await charge(1, 5000, key);

    expect(second.paymentId).toBe(first.paymentId);
  });

  it('an unknown order: NOT_FOUND', async () => {
    const error = await errorOf(charge(99, 5000));

    expect(grpc.status[error.code]).toBe('NOT_FOUND');
    expect(error.details).not.toBe('');
  });

  it('an order that is already paid: FAILED_PRECONDITION', async () => {
    const error = await errorOf(charge(2, 3000));

    expect(grpc.status[error.code]).toBe('FAILED_PRECONDITION');
  });

  it('a wrong amount: INVALID_ARGUMENT, and the order stays pending', async () => {
    const error = await errorOf(charge(1, 1));

    expect(grpc.status[error.code]).toBe('INVALID_ARGUMENT');
    expect(orders.get(1)!.status).toBe('pending');
  });

  it('no idempotency key: INVALID_ARGUMENT, and the order stays pending', async () => {
    const error = await errorOf(charge(1, 5000, ''));

    expect(grpc.status[error.code]).toBe('INVALID_ARGUMENT');
    expect(orders.get(1)!.status).toBe('pending');
  });
});

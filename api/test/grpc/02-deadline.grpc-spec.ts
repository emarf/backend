import { randomUUID } from 'node:crypto';
import { charge } from '../../../exercises/09-grpc/02-charge';
import { errorOf, grpc, startService, within, type Service } from './helpers';

describe('09 · 02 Deadlines', () => {
  let service: Service | undefined;

  afterEach(() => service?.close());

  const request = {
    idempotencyKey: randomUUID(),
    orderId: 1,
    amountCents: 5000,
  };

  it('returns the reply of a healthy service', async () => {
    service = await startService((_, callback) =>
      callback(null, { paymentId: 'p-1' }),
    );

    await expect(charge(service.client, request, 500)).resolves.toEqual({
      paymentId: 'p-1',
    });
  });

  it('a service that never answers: DEADLINE_EXCEEDED after timeoutMs', async () => {
    service = await startService(() => {}); // never calls back
    const started = Date.now();

    const error = await errorOf(
      within(charge(service.client, request, 200), 3000),
    );

    expect(grpc.status[error.code]).toBe('DEADLINE_EXCEEDED');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('a service that answers too late: DEADLINE_EXCEEDED, not the late reply', async () => {
    service = await startService((_, callback) => {
      setTimeout(() => callback(null, { paymentId: 'late' }), 500);
    });

    const error = await errorOf(
      within(charge(service.client, request, 100), 3000),
    );

    expect(grpc.status[error.code]).toBe('DEADLINE_EXCEEDED');
  });
});

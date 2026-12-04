import { randomUUID } from 'node:crypto';
import { chargeWithRetry } from '../../../exercises/09-grpc/03-charge-with-retry';
import type { ChargeHandler } from '../../../exercises/09-grpc/grpc';
import {
  errorOf,
  grpc,
  serviceError,
  startService,
  within,
  type Service,
} from './helpers';

// What the fake payment service does on each call, in order. The last one repeats
type Step = 'ok' | 'unavailable' | 'invalid' | 'slow';

// A payment service that follows `steps` and charges each idempotency key once, like a real one.
// 'slow' charges the order but answers after 400 ms: the reply is lost to a short deadline
function fakePaymentService(steps: Step[]) {
  const keys: string[] = [];
  const payments = new Map<string, string>();
  const handler: ChargeHandler = (call, callback) => {
    const step = steps[Math.min(keys.length, steps.length - 1)];
    const key = call.request.idempotencyKey;
    keys.push(key);
    if (step === 'unavailable')
      return callback(serviceError(grpc.status.UNAVAILABLE));
    if (step === 'invalid')
      return callback(serviceError(grpc.status.INVALID_ARGUMENT));
    if (!payments.has(key)) payments.set(key, randomUUID());
    const reply = { paymentId: payments.get(key)! };
    if (step === 'slow') setTimeout(() => callback(null, reply), 400);
    else callback(null, reply);
  };
  return { handler, keys, payments };
}

describe('09 · 03 Retries', () => {
  let service: Service | undefined;

  afterEach(() => service?.close());

  const noSleep = async () => {};

  it('UNAVAILABLE twice, then a success: the call succeeds', async () => {
    const fake = fakePaymentService(['unavailable', 'unavailable', 'ok']);
    service = await startService(fake.handler);

    const reply = await within(
      chargeWithRetry(service.client, 1, 5000, { sleep: noSleep }),
      5000,
    );

    expect(reply.paymentId).toEqual(expect.any(String));
    expect(fake.keys).toHaveLength(3);
  });

  it('the reply is lost after the charge: a retry does not charge the order twice', async () => {
    const fake = fakePaymentService(['slow', 'ok']);
    service = await startService(fake.handler);

    const reply = await within(
      chargeWithRetry(service.client, 1, 5000, {
        timeoutMs: 150,
        sleep: noSleep,
      }),
      5000,
    );

    expect(fake.keys).toHaveLength(2);
    expect(fake.payments.size).toBe(1); // one charge, whatever the number of calls
    expect(reply.paymentId).toBe([...fake.payments.values()][0]);
  });

  it('INVALID_ARGUMENT: no retry, the error comes out', async () => {
    const fake = fakePaymentService(['invalid', 'ok']);
    service = await startService(fake.handler);

    const error = await errorOf(
      within(
        chargeWithRetry(service.client, 1, 5000, { sleep: noSleep }),
        5000,
      ),
    );

    expect(grpc.status[error.code]).toBe('INVALID_ARGUMENT');
    expect(fake.keys).toHaveLength(1);
  });

  it('gives up after `attempts` calls with the last error', async () => {
    const fake = fakePaymentService(['unavailable']);
    service = await startService(fake.handler);

    const error = await errorOf(
      within(
        chargeWithRetry(service.client, 1, 5000, {
          attempts: 4,
          sleep: noSleep,
        }),
        5000,
      ),
    );

    expect(grpc.status[error.code]).toBe('UNAVAILABLE');
    expect(fake.keys).toHaveLength(4);
  });

  it('waits before each retry, longer every time', async () => {
    const fake = fakePaymentService([
      'unavailable',
      'unavailable',
      'unavailable',
      'ok',
    ]);
    service = await startService(fake.handler);
    const pauses: number[] = [];
    const callsBeforePause: number[] = [];

    await within(
      chargeWithRetry(service.client, 1, 5000, {
        attempts: 4,
        sleep: async (ms) => {
          pauses.push(ms);
          callsBeforePause.push(fake.keys.length);
        },
      }),
      5000,
    );

    // after the 1st, the 2nd and the 3rd call: never before the 1st, never after the last
    expect(callsBeforePause).toEqual([1, 2, 3]);
    expect(pauses[0]).toBeGreaterThanOrEqual(50); // long enough for a service to come back
    expect(pauses[1]).toBeGreaterThan(pauses[0]);
    expect(pauses[2]).toBeGreaterThan(pauses[1]);
  });
});

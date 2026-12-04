import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { charge } from './02-charge';
import { grpc, type ChargeReply, type PaymentClient } from './grpc';

type RetryOptions = {
  attempts?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<unknown>;
};

// Task 03. Charge an order and retry when the call fails for a reason that can pass: at most
// `attempts` calls in all, a pause before each retry that grows every time. A retry must never
// charge the order twice. A request the service refused is not retried: the answer will not
// change. Uses your `charge` from task 02.
export async function chargeWithRetry(
  client: PaymentClient,
  orderId: number,
  amountCents: number,
  { attempts = 3, timeoutMs = 1000, sleep = wait }: RetryOptions = {},
): Promise<ChargeReply> {
  let lastError: unknown;
  const idempotencyKey = randomUUID();

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await charge(
        client,
        { idempotencyKey, orderId, amountCents },
        timeoutMs,
      );
    } catch (error) {
      const code = (error as grpc.ServiceError).code;

      if (
        code === grpc.status.UNAVAILABLE ||
        code === grpc.status.DEADLINE_EXCEEDED
      ) {
        lastError = error;

        if (attempt !== attempts) {
          await sleep(2 ** attempt * 100 * (0.8 + Math.random() * 0.4)); // sleep + jitter
        }
      } else {
        throw error;
      }
    }
  }
  throw lastError;
}

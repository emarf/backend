import { grpc } from './grpc';

export class CircuitOpenError extends Error {
  constructor() {
    super(
      'The circuit is open: the payment service keeps failing, try again later',
    );
  }
}

// The errors that say the service is sick. INVALID_ARGUMENT and the like are the caller's fault
export const SERVICE_FAILURES: readonly grpc.status[] = [
  grpc.status.UNAVAILABLE,
  grpc.status.DEADLINE_EXCEEDED,
];

type BreakerOptions = {
  failureThreshold?: number;
  cooldownMs?: number;
  now?: () => number;
};

// Task 05. A circuit breaker in front of the payment service. `run(fn)` calls fn and returns
// what it returns. After `failureThreshold` service failures in a row, the circuit opens: for
// `cooldownMs`, run() rejects with CircuitOpenError at once and does not call fn at all. After
// the cooldown, one trial call goes through: success closes the circuit, failure opens it again.
export function createBreaker({
  failureThreshold = 3,
  cooldownMs = 10_000,
  now = Date.now,
}: BreakerOptions = {}) {
  let failure = 0;
  let openedAt: number | null = null;

  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (openedAt !== null && now() - openedAt < cooldownMs) {
      throw new CircuitOpenError();
    }

    try {
      const result = await fn();
      failure = 0;
      openedAt = null;
      return result;
    } catch (error) {
      const code = (error as grpc.ServiceError).code;

      if (SERVICE_FAILURES.includes(code)) {
        failure += 1;
      }

      if (failure >= failureThreshold) {
        openedAt = now();
      }

      throw error;
    }
  };
}

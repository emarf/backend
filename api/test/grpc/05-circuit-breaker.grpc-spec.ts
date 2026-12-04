import {
  CircuitOpenError,
  createBreaker,
} from '../../../exercises/09-grpc/05-circuit-breaker';
import { grpc, serviceError } from './helpers';

describe('09 · 05 Circuit breaker', () => {
  let time: number;
  let calls: number;
  let run: ReturnType<typeof createBreaker>;

  beforeEach(() => {
    time = 0;
    calls = 0;
    run = createBreaker({
      failureThreshold: 3,
      cooldownMs: 1000,
      now: () => time,
    });
  });

  const ok = () => run(async () => (calls++, 'ok'));
  const down = () =>
    run(async () => {
      calls++;
      throw serviceError(grpc.status.UNAVAILABLE);
    });
  const invalid = () =>
    run(async () => {
      calls++;
      throw serviceError(grpc.status.INVALID_ARGUMENT);
    });
  const fails = (promise: Promise<unknown>) =>
    promise.then(
      () => 'resolved',
      (error) => (error instanceof CircuitOpenError ? 'open' : 'failed'),
    );

  it('closed: passes results and errors through', async () => {
    await expect(ok()).resolves.toBe('ok');
    expect(await fails(down())).toBe('failed');
    expect(calls).toBe(2);
  });

  it('3 failures in a row open it: the next call fails at once and never runs', async () => {
    for (let i = 0; i < 3; i++) expect(await fails(down())).toBe('failed');

    expect(await fails(ok())).toBe('open');
    expect(await fails(ok())).toBe('open'); // and stays open, however often you call
    expect(await fails(ok())).toBe('open');
    expect(calls).toBe(3);
  });

  it('a success resets the count: failures must be in a row', async () => {
    expect(await fails(down())).toBe('failed');
    expect(await fails(down())).toBe('failed');
    expect(await fails(ok())).toBe('resolved');
    expect(await fails(down())).toBe('failed');
    expect(await fails(down())).toBe('failed');
    expect(await fails(ok())).toBe('resolved');
    expect(calls).toBe(6);
  });

  it('the caller’s own errors (INVALID_ARGUMENT) do not count', async () => {
    for (let i = 0; i < 5; i++) expect(await fails(invalid())).toBe('failed');

    expect(await fails(ok())).toBe('resolved');
    expect(calls).toBe(6);
  });

  it('after the cooldown, a trial call goes through; success closes it', async () => {
    for (let i = 0; i < 3; i++) await fails(down());
    time = 500;
    expect(await fails(ok())).toBe('open');
    time = 999;
    expect(await fails(ok())).toBe('open');

    time = 1000;
    expect(await fails(ok())).toBe('resolved');
    expect(await fails(down())).toBe('failed'); // closed again: one failure does not open it
    expect(await fails(ok())).toBe('resolved');
    expect(calls).toBe(6);
  });

  it('the trial call fails: open again for a whole new cooldown', async () => {
    for (let i = 0; i < 3; i++) await fails(down());
    time = 1000;
    expect(await fails(down())).toBe('failed'); // the trial

    time = 1999;
    expect(await fails(ok())).toBe('open');
    time = 2000;
    expect(await fails(ok())).toBe('resolved');
  });
});

import { setTimeout as sleep } from 'node:timers/promises';
import { Pool } from 'pg';
import {
  chargeOrder,
  ChargeRequest,
} from '../../../exercises/06-concurrency/05-charge-order';
import { barrier, createPool, resetLab, times, together } from './helpers';

// A fake payment provider: counts the charges, takes 100 ms, and can be told to fail
function fakeProvider(failures = 0) {
  const charges: number[] = [];
  let left = failures;
  const provider = async (amountCents: number) => {
    await sleep(100);
    if (left > 0) {
      left -= 1;
      throw new Error('Provider is down');
    }
    charges.push(amountCents);
    return `ch_${charges.length}`;
  };
  return { provider, charges };
}

const REQUEST: ChargeRequest = {
  orderId: 1,
  amountCents: 4500,
  idempotencyKey: 'key-1',
};

describe('06 · 05 Idempotent payment', () => {
  let db: Pool;

  beforeAll(() => {
    db = createPool();
  });

  afterAll(() => db.end());

  beforeEach(() => resetLab(db));

  it('the first request charges once and returns the charge id', async () => {
    const { provider, charges } = fakeProvider();

    expect(await chargeOrder(db, REQUEST, provider)).toEqual({
      status: 'succeeded',
      chargeId: 'ch_1',
    });
    expect(charges).toEqual([4500]);
  });

  it('the same request again (the client retried after a timeout): same answer, no second charge', async () => {
    const { provider, charges } = fakeProvider();
    await chargeOrder(db, REQUEST, provider);

    expect(await chargeOrder(db, REQUEST, provider)).toEqual({
      status: 'succeeded',
      chargeId: 'ch_1',
    });
    expect(charges).toHaveLength(1);
  });

  it('five identical requests at the same moment: one charge, and nobody gets an error', async () => {
    const { provider, charges } = fakeProvider();
    const pause = barrier(5);

    const results = await together(
      times(5, () => () => chargeOrder(db, REQUEST, provider, pause)),
    );

    expect(charges).toHaveLength(1);
    expect(results).toContainEqual({ status: 'succeeded', chargeId: 'ch_1' });
    for (const result of results) {
      expect([
        { status: 'succeeded', chargeId: 'ch_1' },
        { status: 'in_progress' },
      ]).toContainEqual(result);
    }
  });

  it.each([
    ['another amount', { ...REQUEST, amountCents: 9900 }],
    ['another order', { ...REQUEST, orderId: 2 }],
  ])('the same key with %s: key_reused, no charge', async (_, request) => {
    const { provider, charges } = fakeProvider();
    await chargeOrder(db, REQUEST, provider);

    expect(await chargeOrder(db, request, provider)).toEqual({
      status: 'key_reused',
    });
    expect(charges).toHaveLength(1);
  });

  it('the provider failed: the error goes up, and a retry with the same key charges', async () => {
    const { provider, charges } = fakeProvider(1);

    await expect(chargeOrder(db, REQUEST, provider)).rejects.toThrow(
      'Provider is down',
    );
    expect(charges).toHaveLength(0);

    expect(await chargeOrder(db, REQUEST, provider)).toEqual({
      status: 'succeeded',
      chargeId: 'ch_1',
    });
  });
});

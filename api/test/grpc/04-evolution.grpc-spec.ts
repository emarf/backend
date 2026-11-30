import { join } from 'node:path';
import {
  loadPaymentService,
  PROTO_PATH,
} from '../../../exercises/09-grpc/grpc';
import { call, startService, type Service } from './helpers';

const V1 = PROTO_PATH;
const V2 = join(PROTO_PATH, '..', '04-payment-v2.proto');

type Field = { name: string; number: number; type: string };
type MessageType = {
  field: Field[];
  reservedRange: { start: number; end: number }[]; // proto-loader gives `end` inclusive
  reservedName: string[];
};

const chargeRequestType = (protoPath: string) =>
  loadPaymentService(protoPath).definition['payments.v1.ChargeRequest']
    .type as MessageType;

describe('09 · 04 Evolving the contract', () => {
  let service: Service | undefined;
  let received: Record<string, unknown> | undefined;

  afterEach(() => {
    service?.close();
    received = undefined;
  });

  const recordingService = (serverProto: string, clientProto: string) =>
    startService(
      (c, callback) => {
        received = { ...c.request };
        callback(null, { paymentId: 'p-1' });
      },
      { serverProto, clientProto },
    );

  it('an old client, a new server: the order and the amount arrive unchanged', async () => {
    service = await recordingService(V2, V1);

    await call(service.client, {
      idempotencyKey: 'k-1',
      orderId: 7,
      amountCents: 5000,
      note: 'for the receipt',
    });

    expect(received).toMatchObject({
      idempotencyKey: 'k-1',
      orderId: 7,
      amountCents: 5000,
    });
  });

  it('a new client, an old server: the old server still reads the amount', async () => {
    service = await recordingService(V1, V2);

    await call(service.client, {
      idempotencyKey: 'k-1',
      orderId: 7,
      amountCents: 5000,
      currency: 'PLN',
    } as never);

    expect(received).toMatchObject({
      idempotencyKey: 'k-1',
      orderId: 7,
      amountCents: 5000,
    });
  });

  it('v2 has a string field `currency`', () => {
    const currency = chargeRequestType(V2).field.find(
      (f) => f.name === 'currency',
    );

    expect(currency?.type).toBe('TYPE_STRING');
  });

  it('`note` is gone, and nobody can reuse its number or its name', () => {
    const v1Note = chargeRequestType(V1).field.find((f) => f.name === 'note')!;
    const v2 = chargeRequestType(V2);

    expect(v2.field.map((f) => f.name)).not.toContain('note');
    expect(
      v2.reservedRange.some(
        (r) => r.start <= v1Note.number && v1Note.number <= r.end,
      ),
    ).toBe(true);
    expect(v2.reservedName).toContain('note');
  });
});

import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { join } from 'node:path';

export { grpc };

export const PROTO_PATH = join(__dirname, 'payment.proto');

// proto-loader turns snake_case fields into camelCase, and fills missing fields with defaults
const LOADER_OPTIONS: protoLoader.Options = { defaults: true };

// The messages of payment.proto as TypeScript types
export type ChargeRequest = {
  idempotencyKey: string;
  orderId: number;
  amountCents: number;
  note?: string;
};
export type ChargeReply = { paymentId: string };

export type ChargeHandler = grpc.handleUnaryCall<ChargeRequest, ChargeReply>;

export interface PaymentClient extends grpc.Client {
  charge(
    request: ChargeRequest,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<ChargeReply>,
  ): grpc.ClientUnaryCall;
}

// Reads a .proto file at runtime. Real projects usually generate typed code from it instead
// (buf, ts-proto); the wire format is the same
export function loadPaymentService(protoPath = PROTO_PATH) {
  const definition = protoLoader.loadSync(protoPath, LOADER_OPTIONS);
  const loaded = grpc.loadPackageDefinition(definition) as unknown as {
    payments: { v1: { PaymentService: grpc.ServiceClientConstructor } };
  };
  return { definition, PaymentService: loaded.payments.v1.PaymentService };
}

export function createPaymentClient(
  address: string,
  protoPath = PROTO_PATH,
): PaymentClient {
  const { PaymentService } = loadPaymentService(protoPath);
  return new PaymentService(
    address,
    grpc.credentials.createInsecure(),
  ) as unknown as PaymentClient;
}

// Starts the payment service on a free port. Insecure is fine on localhost only: in production
// the services talk over TLS
export async function startPaymentServer(
  charge: ChargeHandler,
  protoPath = PROTO_PATH,
): Promise<{ address: string; server: grpc.Server }> {
  const { PaymentService } = loadPaymentService(protoPath);
  const server = new grpc.Server();
  server.addService(PaymentService.service, { charge });
  const port = await new Promise<number>((resolve, reject) =>
    server.bindAsync(
      '127.0.0.1:0',
      grpc.ServerCredentials.createInsecure(),
      (error, port) => (error ? reject(error) : resolve(port)),
    ),
  );
  return { address: `127.0.0.1:${port}`, server };
}

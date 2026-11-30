import {
  createPaymentClient,
  grpc,
  startPaymentServer,
  type ChargeHandler,
  type ChargeReply,
  type ChargeRequest,
  type PaymentClient,
} from '../../../exercises/09-grpc/grpc';

export { grpc };

export type Service = {
  client: PaymentClient;
  server: grpc.Server;
  close: () => void;
};

// A payment server with `handler` and a client connected to it
export async function startService(
  handler: ChargeHandler,
  {
    serverProto,
    clientProto,
  }: { serverProto?: string; clientProto?: string } = {},
): Promise<Service> {
  const { address, server } = await startPaymentServer(handler, serverProto);
  const client = createPaymentClient(address, clientProto);
  return {
    client,
    server,
    close: () => {
      client.close();
      server.forceShutdown();
    },
  };
}

// A plain call with no deadline, for the tasks that are not about the client
export function call(
  client: PaymentClient,
  request: ChargeRequest,
): Promise<ChargeReply> {
  return new Promise((resolve, reject) =>
    client.charge(request, {}, (error, reply) =>
      error ? reject(error) : resolve(reply!),
    ),
  );
}

// The gRPC error a call rejects with, or a failure if it resolves
export async function errorOf(
  promise: Promise<unknown>,
): Promise<grpc.ServiceError> {
  try {
    await promise;
  } catch (error) {
    return error as grpc.ServiceError;
  }
  throw new Error('Expected the call to fail, but it succeeded');
}

// Rejects if `promise` takes longer than `ms`, so a call with no deadline fails the test fast
export function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer within ${ms} ms: the call hangs`)),
      ms,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export const serviceError = (code: grpc.status, details = grpc.status[code]) =>
  Object.assign(new Error(details), { code, details });

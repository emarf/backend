import type { ChargeReply, ChargeRequest, PaymentClient } from './grpc';

// Task 02. The ticket app's side of Charge: call the payment service and return its reply.
// The payment service can hang (a stuck database, a long GC pause). The caller must get an
// answer within `timeoutMs` anyway: the reply or a DEADLINE_EXCEEDED error.
export function charge(
  client: PaymentClient,
  request: ChargeRequest,
  timeoutMs = 1000,
): Promise<ChargeReply> {
  return new Promise((resolve, reject) => {
    client.charge(
      request,
      { deadline: Date.now() + timeoutMs },
      (error, reply) => (error ? reject(error) : resolve(reply!)),
    );
  });
}

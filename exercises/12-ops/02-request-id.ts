import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

// Task 02. A request id ties together every log line of one request, and of the same request in
// the other services it calls: the caller sends it in the `x-request-id` header. The middleware
// sets the id, and any code deeper down (a service, the logger) reads it with getRequestId(),
// without passing it through every function.

const storage = new AsyncLocalStorage<string>();
const regex = /^[a-zA-Z0-9_-]{1,64}$/;

export function requestId(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const reqHeaderId = req.headers['x-request-id'];
  const currentId =
    typeof reqHeaderId === 'string' && regex.test(reqHeaderId)
      ? reqHeaderId
      : randomUUID();

  res.setHeader('x-request-id', currentId);

  storage.run(currentId, next);
}

export function getRequestId(): string | undefined {
  return storage.getStore();
}

import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

// Task 02. A request id ties together every log line of one request, and of the same request in
// the other services it calls: the caller sends it in the `x-request-id` header. The middleware
// sets the id, and any code deeper down (a service, the logger) reads it with getRequestId(),
// without passing it through every function.
let currentId: string | undefined;

export function requestId(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  currentId = randomUUID();
  res.setHeader('x-request-id', currentId);
  next();
}

export function getRequestId(): string | undefined {
  return currentId;
}

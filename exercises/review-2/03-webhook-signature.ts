// Task 03. `rawBody` is the request body exactly as it arrived, `header` is the value of the
// `Payment-Signature` header, for example "t=1762700000,v1=5f2b...". Return true only when the
// payment provider really sent this body, less than 5 minutes ago.
export function verifyWebhook(
  rawBody: string,
  header: string,
  secret: string,
): boolean {
  throw new Error('Not implemented');
}

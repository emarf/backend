// Task 03. `rawBody` is the request body exactly as it arrived, `header` is the value of the
// `Payment-Signature` header, for example "t=1762700000,v1=5f2b...". Return true only when the
// payment provider really sent this body, less than 5 minutes ago.
import crypto from 'crypto';

export function verifyWebhook(
  rawBody: string,
  header: string,
  secret: string,
): boolean {
  const headerData: Record<string, string> = {};

  header.split(',').forEach((part) => {
    const [key, value] = part.split('=');
    headerData[key] = value;
  });

  if (!headerData.v1 || !headerData.t) return false;

  const isTimeValid =
    Math.abs(Number(headerData.t) - Math.floor(new Date().getTime() / 1000)) <
    300;

  if (!isTimeValid) return false;

  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${headerData.t}.${rawBody}`)
    .digest('hex');

  const received = Buffer.from(headerData.v1, 'hex');
  const expected = Buffer.from(signature, 'hex');

  if (received.length !== expected.length) return false;

  return crypto.timingSafeEqual(received, expected);
}

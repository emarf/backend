import { createHmac } from 'node:crypto';
import { verifyWebhook } from '../../../exercises/review-2/03-webhook-signature';

const SECRET = 'whsec_test';
const BODY = '{"type":"payment.succeeded","orderId":42}';
const now = () => Math.floor(Date.now() / 1000);

// Signs the way the payment provider does: HMAC-SHA256 of "<timestamp>.<raw body>", hex
const header = (t: number, body = BODY, secret = SECRET) =>
  `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

describe('Review 2 · 03 Is this webhook really from the payment provider?', () => {
  it('accepts a fresh, correctly signed webhook', () => {
    expect(verifyWebhook(BODY, header(now()), SECRET)).toBe(true);
  });

  it('refuses a changed body', () => {
    const changed = BODY.replace('42', '43');
    expect(verifyWebhook(changed, header(now()), SECRET)).toBe(false);
  });

  it('refuses a signature made with another secret', () => {
    expect(verifyWebhook(BODY, header(now(), BODY, 'other'), SECRET)).toBe(
      false,
    );
  });

  it('refuses a changed timestamp (the timestamp is signed too)', () => {
    const signature = header(now() - 1).split('v1=')[1];
    expect(verifyWebhook(BODY, `t=${now()},v1=${signature}`, SECRET)).toBe(
      false,
    );
  });

  it('refuses a webhook older than 5 minutes, even with a valid signature (replay)', () => {
    expect(verifyWebhook(BODY, header(now() - 301), SECRET)).toBe(false);
    expect(verifyWebhook(BODY, header(now() - 299), SECRET)).toBe(true);
  });

  it.each([
    ['an empty header', ''],
    ['no signature', `t=${now()}`],
    ['no timestamp', 'v1=abc'],
    ['a short signature', `t=${now()},v1=abc`],
    ['a signature that is not hex', `t=${now()},v1=${'z'.repeat(64)}`],
    ['garbage', 'hello'],
  ])('returns false (and does not throw) for %s', (_, value) => {
    expect(verifyWebhook(BODY, value, SECRET)).toBe(false);
  });
});

import { createHmac } from 'node:crypto';
import {
  hashPassword,
  sessionCookieOptions,
  signToken,
  verifyToken,
} from '../../../exercises/review-2/05-find-the-bugs';

const SECRET = 'review-secret';
const b64 = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
const sign = (data: string) =>
  createHmac('sha256', SECRET).update(data).digest('base64url');
const now = () => Math.floor(Date.now() / 1000);

describe('Review 2 · 05 Find the bugs', () => {
  it('the same password hashed twice gives two different hashes', async () => {
    expect(await hashPassword('qwerty123')).not.toBe(
      await hashPassword('qwerty123'),
    );
  });

  it('a token expires in 15 minutes, counted in seconds', () => {
    const [, payload] = signToken(7, SECRET).split('.');
    const { sub, iat, exp } = JSON.parse(
      Buffer.from(payload, 'base64url').toString(),
    );
    expect(sub).toBe(7);
    expect(Math.abs(iat - now())).toBeLessThanOrEqual(2);
    expect(exp - iat).toBe(900);
  });

  it('a valid token is accepted', () => {
    expect(verifyToken(signToken(7, SECRET), SECRET)).toEqual({ sub: 7 });
  });

  it('an expired token is refused', () => {
    const data = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 7, iat: now() - 1000, exp: now() - 100 })}`;
    expect(verifyToken(`${data}.${sign(data)}`, SECRET)).toBeNull();
  });

  it('a token with "alg": "none" and no signature is refused', () => {
    const data = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 7, iat: now(), exp: now() + 900 })}`;
    expect(verifyToken(`${data}.`, SECRET)).toBeNull();
  });

  it.each([
    [
      'a short signature',
      () => `${signToken(7, SECRET).split('.').slice(0, 2).join('.')}.abc`,
    ],
    ['garbage', () => 'not.a.token'],
    ['one part', () => 'hello'],
  ])('%s gives null, not an exception', (_, token) => {
    expect(verifyToken(token(), SECRET)).toBeNull();
  });

  it('the session cookie lives 7 days and JavaScript cannot read it', () => {
    expect(sessionCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  });
});

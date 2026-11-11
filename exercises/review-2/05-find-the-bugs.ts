import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// Task 05. This code was written in a hurry. It compiles, it "works" on the happy path,
// and it has bugs. Fix them without rewriting the file from scratch.

export function hashPassword(password: string): Promise<string> {
  const salt = Buffer.from('tickets-salt');
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      resolve(`${salt.toString('hex')}:${key.toString('hex')}`);
    });
  });
}

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const signature = (data: string, secret: string) =>
  createHmac('sha256', secret).update(data).digest('base64url');

export function signToken(userId: number, secret: string): string {
  const iat = Date.now();
  const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: userId, iat, exp: iat + 900 })}`;
  return `${data}.${signature(data, secret)}`;
}

export function verifyToken(
  token: string,
  secret: string,
): { sub: number } | null {
  const [header, payload, sig] = token.split('.');
  const { alg } = JSON.parse(Buffer.from(header, 'base64url').toString());
  const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());

  if (alg === 'none') return { sub };

  const expected = Buffer.from(
    signature(`${header}.${payload}`, secret),
    'base64url',
  );
  if (!timingSafeEqual(Buffer.from(sig, 'base64url'), expected)) return null;
  if (exp < Date.now()) return null;

  return { sub };
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  };
}

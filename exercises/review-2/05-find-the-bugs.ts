import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// Task 05. This code was written in a hurry. It compiles, it "works" on the happy path,
// and it has bugs. Fix them without rewriting the file from scratch.

export function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');

  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, key) => {
      if (err) return reject(err);
      resolve(`${salt}:${key.toString('hex')}`);
    });
  });
}

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const signature = (data: string, secret: string) =>
  createHmac('sha256', secret).update(data).digest('base64url');

export function signToken(userId: number, secret: string): string {
  const iat = Math.floor(Date.now() / 1000);
  const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: userId, iat, exp: iat + 900 })}`;
  return `${data}.${signature(data, secret)}`;
}

export function verifyToken(
  token: string,
  secret: string,
): { sub: number } | null {
  const [header, payload, sig] = token.split('.');
  if (!sig) return null;

  const expected = Buffer.from(
    signature(`${header}.${payload}`, secret),
    'base64url',
  );
  const received = Buffer.from(sig, 'base64url');

  if (expected.length !== received.length) return null;

  if (!timingSafeEqual(received, expected)) return null;

  const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());

  if (exp <= Math.floor(Date.now() / 1000)) return null;

  return { sub };
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 7 * 1000,
  };
}

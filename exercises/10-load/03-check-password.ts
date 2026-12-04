import { scryptSync, timingSafeEqual } from 'node:crypto';

export type StoredPassword = { salt: Buffer; hash: Buffer };

// Task 03. The login handler calls this for every login. The answer is right, and the function
// is async. Under load, though, the whole server stops answering while users log in, even the
// requests that have nothing to do with passwords.
export async function checkPassword(
  password: string,
  stored: StoredPassword,
): Promise<boolean> {
  const hash = scryptSync(password, stored.salt, stored.hash.length);
  return timingSafeEqual(hash, stored.hash);
}

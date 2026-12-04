import { randomBytes, scryptSync } from 'node:crypto';
import {
  checkPassword,
  type StoredPassword,
} from '../../../exercises/10-load/03-check-password';
import { startServer, timed, type TestServer } from './helpers';

const salt = randomBytes(16);
const stored: StoredPassword = { salt, hash: scryptSync('secret', salt, 64) };

// POST /login checks the password, GET /health only says ok
const startApp = () =>
  startServer(async (req, res) => {
    if (req.url === '/login') {
      const password = req.headers['x-password'] as string;
      res.statusCode = (await checkPassword(password, stored)) ? 200 : 401;
    }
    res.end();
  });

const login = (url: string, password: string) =>
  fetch(`${url}/login`, {
    method: 'POST',
    headers: { 'x-password': password },
  });

describe('03 · The blocked event loop', () => {
  let app: TestServer;
  beforeAll(async () => (app = await startApp()));
  afterAll(() => app.close());

  it('accepts the right password and refuses a wrong one', async () => {
    expect((await login(app.url, 'secret')).status).toBe(200);
    expect((await login(app.url, 'wrong')).status).toBe(401);
  });

  it('answers /health at once while 12 users log in', async () => {
    await fetch(`${app.url}/health`); // open the connection before we measure
    const logins = Array.from({ length: 12 }, () => login(app.url, 'secret'));
    const health = await timed(fetch(`${app.url}/health`));
    const statuses = (await Promise.all(logins)).map((r) => r.status);

    expect(statuses).toEqual(Array<number>(12).fill(200));
    // One scrypt takes ~20 ms of CPU. If the main thread runs them, /health waits for all 12
    expect(health.ms).toBeLessThan(60);
  });

  it('runs the hashes in parallel, not one after another', async () => {
    const one = await timed(checkPassword('secret', stored));
    const four = await timed(
      Promise.all(
        Array.from({ length: 4 }, () => checkPassword('secret', stored)),
      ),
    );
    // libuv has 4 threads by default: 4 hashes take about as long as one, not 4 times longer
    expect(four.ms).toBeLessThan(one.ms * 2.5);
  });
});

import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import {
  getRequestId,
  requestId,
} from '../../../exercises/12-ops/02-request-id';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A route that waits `?wait=ms` (a database query), then answers with the id it can see
let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer((req, res) =>
    requestId(req, res, () => {
      void (async () => {
        const wait = Number(
          new URL(req.url!, 'http://x').searchParams.get('wait'),
        );
        await sleep(wait);
        res.end(getRequestId() ?? 'none');
      })();
    }),
  );
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((r) => server.close(r)));

const get = (path: string, id?: string) =>
  fetch(base + path, { headers: id ? { 'x-request-id': id } : {} });

describe('02 · Request id', () => {
  it('gives a request without an id a new one, in the response header too', async () => {
    const res = await get('/?wait=0');
    const id = res.headers.get('x-request-id');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await res.text()).toBe(id);
  });

  it('keeps the id that came from the caller, so one id follows the request across services', async () => {
    const res = await get('/?wait=0', 'checkout-123');
    expect(res.headers.get('x-request-id')).toBe('checkout-123');
    expect(await res.text()).toBe('checkout-123');
  });

  it('keeps the ids of requests in flight apart', async () => {
    // The slow one starts first, the fast one starts and ends while the slow one waits
    const slow = get('/?wait=150', 'slow');
    await sleep(30);
    const fast = get('/?wait=0', 'fast');
    expect(await (await fast).text()).toBe('fast');
    expect(await (await slow).text()).toBe('slow');
  });

  it('does not trust an id that is too long or has odd characters', async () => {
    for (const bad of ['x'.repeat(200), 'a b <script>']) {
      const res = await get('/?wait=0', bad);
      const id = res.headers.get('x-request-id');
      expect(id).not.toBe(bad);
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('has no id outside a request', () => {
    expect(getRequestId()).toBeUndefined();
  });
});

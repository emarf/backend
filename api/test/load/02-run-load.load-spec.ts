import { runLoad } from '../../../exercises/10-load/02-run-load';
import { sleep, startServer, timed, type TestServer } from './helpers';

// Every request takes 20 ms on the server. The server counts how many are in flight at once
function slowServer(status: (n: number) => number = () => 200) {
  const stats = { inFlight: 0, maxInFlight: 0, received: 0 };
  const start = () =>
    startServer(async (_req, res) => {
      stats.received += 1;
      const n = stats.received;
      stats.inFlight += 1;
      stats.maxInFlight = Math.max(stats.maxInFlight, stats.inFlight);
      await sleep(20);
      stats.inFlight -= 1;
      res.statusCode = status(n);
      res.end('ok');
    });
  return { stats, start };
}

describe('02 · A load generator', () => {
  let server: TestServer | undefined;
  afterEach(() => server?.close());

  it('keeps exactly `concurrency` requests in flight', async () => {
    const { stats, start } = slowServer();
    server = await start();
    const result = await runLoad({
      url: server.url,
      concurrency: 10,
      durationMs: 500,
    });

    expect(stats.maxInFlight).toBe(10);
    // 10 users × 500 ms / 20 ms ≈ 250 requests; one user at a time would do ≈ 25
    expect(result.requests).toBeGreaterThan(120);
    expect(result.requests).toBe(stats.received);
    expect(result.errors).toBe(0);
  });

  it('reports the throughput and the latency', async () => {
    const { start } = slowServer();
    server = await start();
    const result = await runLoad({
      url: server.url,
      concurrency: 5,
      durationMs: 500,
    });

    // Little's law: rps ≈ concurrency / latency = 5 / 0.02 s = 250
    expect(result.rps).toBeGreaterThan(120);
    expect(result.rps).toBeLessThan(260);
    expect(result.latency.count).toBe(result.requests);
    expect(result.latency.p50).toBeGreaterThanOrEqual(19);
    expect(result.latency.p50).toBeLessThan(60);
  });

  it('stops starting requests when the time is over', async () => {
    const { start } = slowServer();
    server = await start();
    const { ms } = await timed(
      runLoad({ url: server.url, concurrency: 10, durationMs: 300 }),
    );
    expect(ms).toBeGreaterThanOrEqual(300);
    expect(ms).toBeLessThan(400);
  });

  it('counts a 500 as an error: fetch does not throw on it', async () => {
    const { start } = slowServer((n) => (n % 2 === 0 ? 500 : 200));
    server = await start();
    const result = await runLoad({
      url: server.url,
      concurrency: 4,
      durationMs: 300,
    });

    expect(result.requests).toBeGreaterThan(20);
    expect(result.errors).toBeGreaterThanOrEqual(
      Math.floor(result.requests / 2) - 4,
    );
    expect(result.errors).toBeLessThanOrEqual(
      Math.ceil(result.requests / 2) + 4,
    );
  });

  it('counts a request with no response as an error', async () => {
    const result = await runLoad({
      url: 'http://127.0.0.1:1', // nothing listens there
      concurrency: 2,
      durationMs: 100,
    });
    expect(result.requests).toBeGreaterThan(0);
    expect(result.errors).toBe(result.requests);
  });
});

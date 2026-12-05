import { summarize, type Summary } from './01-percentiles';

export type LoadOptions = {
  url: string;
  concurrency: number; // how many virtual users send requests at the same time
  durationMs: number;
};

export type LoadResult = {
  requests: number;
  errors: number; // the requests that failed: no response, or a status that is not 2xx
  rps: number; // requests per second over the whole run
  latency: Summary; // every request, the failed ones too
};

// Task 02. A tiny load generator, the same model as k6: `concurrency` virtual users, each one
// sends a request, waits for the answer, and sends the next, until `durationMs` is over. No
// request starts after that.
export async function runLoad({
  url,
  concurrency,
  durationMs,
}: LoadOptions): Promise<LoadResult> {
  const latencies: number[] = [];
  let errors = 0;
  const started = performance.now();
  const endAt = started + durationMs;

  const handleFetch = async () => {
    while (performance.now() < endAt) {
      const sent = performance.now();
      try {
        const response = await fetch(url);
        if (!response.ok) {
          errors += 1;
        }
      } catch {
        errors += 1;
      }
      latencies.push(performance.now() - sent);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, handleFetch));

  const seconds = (performance.now() - started) / 1000;
  return {
    requests: latencies.length,
    errors,
    rps: latencies.length / seconds,
    latency: summarize(latencies),
  };
}

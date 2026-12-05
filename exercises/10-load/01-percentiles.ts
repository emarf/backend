export type Summary = {
  count: number;
  mean: number;
  p50: number;
  p95: number;
  p99: number;
  max: number | undefined;
};

// Task 01. Sum up the latencies of a load test, in milliseconds. A percentile is the
// nearest-rank one: sort the samples, and pN is the smallest sample that at least N% of all the
// samples are less than or equal to. No samples → every field is 0. The caller's array must not
// change.
export function summarize(samples: number[]): Summary {
  if (samples.length === 0) {
    return {
      count: 0,
      mean: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      max: 0,
    };
  }

  const sortedSamples = samples.toSorted((a, b) => a - b);
  const count = sortedSamples.length;
  const mean = sortedSamples.reduce((sum, s) => sum + s, 0) / count;
  const at = (p: number) => sortedSamples[Math.ceil((p / 100) * count) - 1];

  return {
    count,
    mean,
    p50: at(50),
    p95: at(95),
    p99: at(99),
    max: sortedSamples.at(-1),
  };
}

export type Summary = {
  count: number;
  mean: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
};

// Task 01. Sum up the latencies of a load test, in milliseconds. A percentile is the
// nearest-rank one: sort the samples, and pN is the smallest sample that at least N% of all the
// samples are less than or equal to. No samples → every field is 0. The caller's array must not
// change.
export function summarize(samples: number[]): Summary {
  const count = samples.length;
  const mean = samples.reduce((sum, s) => sum + s, 0) / count;
  const at = (p: number) => samples[Math.floor((p / 100) * count)];

  return {
    count,
    mean,
    p50: at(50),
    p95: at(95),
    p99: at(99),
    max: Math.max(...samples),
  };
}

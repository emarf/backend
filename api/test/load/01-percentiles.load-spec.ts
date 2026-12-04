import { summarize } from '../../../exercises/10-load/01-percentiles';

describe('01 · Percentiles', () => {
  it('takes the nearest-rank percentile of the sorted samples', () => {
    // 1..100 in a shuffled order: pN is exactly N
    const samples = Array.from({ length: 100 }, (_, i) => ((i * 37) % 100) + 1);
    expect(summarize(samples)).toEqual({
      count: 100,
      mean: 50.5,
      p50: 50,
      p95: 95,
      p99: 99,
      max: 100,
    });
  });

  it('rounds the rank up when it falls between two samples', () => {
    // 10 samples: p50 is the 5th, p95 and p99 are the 10th
    const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].reverse();
    const { p50, p95, p99 } = summarize(samples);
    expect({ p50, p95, p99 }).toEqual({ p50: 50, p95: 100, p99: 100 });
  });

  it('shows the slow tail that the mean hides', () => {
    // 98 fast requests and 2 that hang for 3 s: the mean looks fine, p99 does not
    const samples = [...Array<number>(98).fill(20), 3000, 3000];
    const summary = summarize(samples);
    expect(summary.mean).toBeCloseTo(79.6);
    expect(summary.p50).toBe(20);
    expect(summary.p95).toBe(20);
    expect(summary.p99).toBe(3000);
  });

  it('does not change the array it gets', () => {
    const samples = [30, 10, 20];
    summarize(samples);
    expect(samples).toEqual([30, 10, 20]);
  });

  it('returns zeros for no samples', () => {
    expect(summarize([])).toEqual({
      count: 0,
      mean: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      max: 0,
    });
  });

  it('works for a real load test size', () => {
    // Math.max(...array) with this many arguments overflows the call stack
    const samples = Array.from({ length: 200_000 }, (_, i) => i % 1000);
    expect(summarize(samples).max).toBe(999);
  });
});

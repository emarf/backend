export type Observation = {
  method: string;
  route: string | undefined; // the route template, '/events/:id'; undefined when no route matched
  path: string; // the URL the client asked for, '/events/17'
  status: number;
  seconds: number;
};

type Series = { labels: string; buckets: number[]; sum: number; count: number };

// Task 03. Request duration as a Prometheus histogram. Prometheus scrapes GET /metrics every few
// seconds, stores every series (one per set of label values) and draws the graphs and alerts:
// RPS, error rate, p95. A histogram counts requests per bucket: le="0.1" is "took 0.1 s or less".
// render() is done; observe() has two bugs.
export function createMetrics(bounds: number[] = [0.05, 0.1, 0.25, 0.5, 1]) {
  const series = new Map<string, Series>();

  function observe({ method, path, status, seconds }: Observation): void {
    const labels = `method="${method}",route="${path}",status="${status}"`;
    let s = series.get(labels);
    if (!s) {
      s = { labels, buckets: bounds.map(() => 0), sum: 0, count: 0 };
      series.set(labels, s);
    }
    const i = bounds.findIndex((le) => seconds <= le);
    if (i !== -1) s.buckets[i]++;
    s.sum += seconds;
    s.count++;
  }

  function render(): string {
    const name = 'http_request_duration_seconds';
    const lines = [`# TYPE ${name} histogram`];
    for (const s of series.values()) {
      bounds.forEach((le, i) => {
        lines.push(`${name}_bucket{${s.labels},le="${le}"} ${s.buckets[i]}`);
      });
      lines.push(`${name}_bucket{${s.labels},le="+Inf"} ${s.count}`);
      lines.push(`${name}_sum{${s.labels}} ${s.sum}`);
      lines.push(`${name}_count{${s.labels}} ${s.count}`);
    }
    return lines.join('\n') + '\n';
  }

  return { observe, render };
}

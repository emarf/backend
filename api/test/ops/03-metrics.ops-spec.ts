import { createMetrics } from '../../../exercises/12-ops/03-metrics';

const series = (text: string) =>
  text
    .split('\n')
    .filter((l) => l.startsWith('http_request_duration_seconds_count'));
const value = (text: string, start: string) => {
  const line = text.split('\n').find((l) => l.startsWith(start));
  if (!line) throw new Error(`no line starts with ${start}\n${text}`);
  return Number(line.split(' ').at(-1));
};

describe('03 · Metrics', () => {
  it('labels by the route template, not the URL: one series for every event page', () => {
    const m = createMetrics();
    for (let id = 1; id <= 1000; id++) {
      m.observe({
        method: 'GET',
        route: '/events/:id',
        path: `/events/${id}`,
        status: 200,
        seconds: 0.02,
      });
    }
    const text = m.render();
    expect(series(text)).toHaveLength(1);
    expect(text).not.toContain('/events/17');
    expect(
      value(
        text,
        'http_request_duration_seconds_count{method="GET",route="/events/:id",status="200"}',
      ),
    ).toBe(1000);
  });

  it('puts every request that matched no route in one series', () => {
    const m = createMetrics();
    for (const path of ['/wp-admin', '/.env', '/phpmyadmin', '/x'.repeat(50)]) {
      m.observe({
        method: 'GET',
        route: undefined,
        path,
        status: 404,
        seconds: 0.001,
      });
    }
    const text = m.render();
    expect(series(text)).toHaveLength(1);
    expect(text).toContain('route="unmatched"');
    expect(text).not.toContain('wp-admin');
  });

  it('counts buckets cumulatively: le="0.25" includes everything faster', () => {
    const m = createMetrics([0.1, 0.25, 0.5]);
    for (const seconds of [0.05, 0.2, 0.3, 2]) {
      m.observe({
        method: 'GET',
        route: '/events',
        path: '/events',
        status: 200,
        seconds,
      });
    }
    const text = m.render();
    const bucket = (le: string) =>
      value(
        text,
        `http_request_duration_seconds_bucket{method="GET",route="/events",status="200",le="${le}"}`,
      );
    expect(bucket('0.1')).toBe(1);
    expect(bucket('0.25')).toBe(2);
    expect(bucket('0.5')).toBe(3);
    expect(bucket('+Inf')).toBe(4);
    expect(
      value(
        text,
        'http_request_duration_seconds_count{method="GET",route="/events",status="200"}',
      ),
    ).toBe(4);
    expect(
      value(
        text,
        'http_request_duration_seconds_sum{method="GET",route="/events",status="200"}',
      ),
    ).toBeCloseTo(2.55);
  });

  it('keeps different status codes apart, so the error rate can be computed', () => {
    const m = createMetrics();
    m.observe({
      method: 'POST',
      route: '/orders',
      path: '/orders',
      status: 201,
      seconds: 0.03,
    });
    m.observe({
      method: 'POST',
      route: '/orders',
      path: '/orders',
      status: 500,
      seconds: 0.03,
    });
    expect(series(m.render())).toHaveLength(2);
  });
});

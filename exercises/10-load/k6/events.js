// Task 06, a lab with no test. Run it against your own API:
//   pnpm db:up && pnpm api:dev      (in one terminal)
//   k6 run exercises/10-load/k6/events.js
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  // TODO 1: ramp up instead of starting at full load: 10 s to 20 users, 30 s at 20, 10 s down to 0
  stages: [
    { duration: '10s', target: 50 },
    { duration: '30s', target: 50 },
    { duration: '10s', target: 0 },
  ],
  // vus: 1,
  // duration: '10s',
  // TODO 2: fail the run if p95 is over 200 ms, or more than 1% of the requests fail
  thresholds: {
    http_req_duration: ['p(95)<200'], // 95% of requests should be under 200ms
    http_req_failed: ['rate<0.01'], // http errors should be less than 1%
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const res = http.get(`${BASE_URL}/events?limit=20`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}

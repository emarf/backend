// Task 06, a lab with no test. Run it against your own API:
//   pnpm db:up && pnpm api:dev      (in one terminal)
//   k6 run exercises/10-load/k6/events.js
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  // TODO 1: ramp up instead of starting at full load: 10 s to 20 users, 30 s at 20, 10 s down to 0
  vus: 1,
  duration: '10s',
  // TODO 2: fail the run if p95 is over 200 ms, or more than 1% of the requests fail
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const res = http.get(`${BASE_URL}/events?limit=20`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}

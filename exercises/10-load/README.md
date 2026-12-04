# Module 10. Load

The ticket app works for one user. Sales for a big concert open at 10:00, and at 10:00:01 it
gets two thousand requests a second. Some pages answer in 20 ms, some in 8 s, some not at all,
and the logs show no errors. This module is about seeing that before the users do: how to load
an app on purpose, how to read the numbers it gives back, and four bottlenecks that only show
up under load.

## How to work

```bash
pnpm db:up                # Postgres, for task 04 (the setup needs it for every task)
pnpm test:load            # all module 10 checks
pnpm test:load 03         # one task (api/test/load/03-*.load-spec.ts)
```

Tasks 01–05 are plain functions with tests. Task 06 is a lab with [k6](https://grafana.com/docs/k6/latest/)
against your own API, and it has no test: you read the numbers yourself.

## Load in five ideas

**Throughput and latency are two numbers.** Throughput is how many requests the app finishes
per second (RPS). Latency is how long one request takes. A road has the same two: cars per hour,
and minutes per trip. Under more load, RPS grows up to a limit, and after that only latency
grows.

**The mean lies, percentiles do not.** p95 = 300 ms means 95% of the requests took 300 ms or
less, and 5% took longer. The mean of 98 requests at 20 ms and 2 at 3 s is 80 ms: it looks fine,
and two users waited 3 s. A page makes many requests, so a user hits the p99 of each one much
more often than 1% of the time. SLOs are written in percentiles: "p95 under 200 ms, errors under
1%". It is the same idea as Core Web Vitals on the frontend: LCP is judged at p75, never by the
mean.

**Little's law: concurrency = RPS × latency.** 100 RPS at 200 ms each means 20 requests are in
the app at any moment. Turn it around: 20 virtual users with 200 ms latency can never make more
than 100 RPS. When latency grows, the requests in flight pile up: connections, memory, the
database pool. That is how a slow dependency takes down an app that has nothing wrong with it.

**A queue is where the time goes.** Every limited resource has a queue in front of it: the
event loop, the libuv thread pool, the database pool, the database's own connections. Under
load, a request spends most of its time waiting in one of these queues, not doing work. Finding
the bottleneck means finding the queue that grows.

**Node has one thread for your code.** Async I/O does not block it: while one request waits for
Postgres, the event loop serves the others. CPU work does: a sync hash, a big `JSON.parse`, a
regex on a long string. While it runs, no other request in the process moves, `/health`
included. On the frontend it is the same main thread that freezes the page during a long task.

| Bottleneck                                   | Symptom under load                     | Task |
| -------------------------------------------- | -------------------------------------- | ---- |
| You cannot see the slow tail                 | the mean is fine, users complain       | 01   |
| The load test itself is wrong                | numbers too low, errors as successes   | 02   |
| CPU work on the event loop                   | every endpoint is slow, CPU at 100%    | 03   |
| A pool connection held during a network call | requests wait for the pool, DB is idle | 04   |
| A hot key expires, every request loads it    | the database spikes once a minute      | 05   |

## Tasks

### 01 · Percentiles

File: [`01-percentiles.ts`](01-percentiles.ts). `summarize` turns a list of latencies into the
numbers a load test report shows. The starter picks the percentiles from the array as it came,
and it breaks on an empty array and on a long one. Read the comment for the exact rule (nearest
rank), and remember which array methods change the array they are called on.

Learn: why you cannot average percentiles (the p95 of two servers is not the mean of their two
p95s); how real tools store latencies without keeping every sample (histograms, HdrHistogram);
and what "tail latency" and an SLO are.

### 02 · A load generator

File: [`02-run-load.ts`](02-run-load.ts). Before you use k6, build a small one, so you know what
its numbers mean. The starter has two bugs:

1. It has one virtual user, whatever `concurrency` says.
2. A `500` counts as a success. Think of what `fetch` does with an HTTP error status, and what
   you check after it on the frontend.
   When you fix the first one, your users share one `latencies` array and one `errors` counter.
   Is that a race, like the lost update in module 6? Why not, in Node?

Learn: the closed model (a fixed number of users, each waits for its answer: k6 `vus`) against
the open model (a fixed arrival rate, whatever the latency: k6 `constant-arrival-rate`); why the
closed model hides a slow server (slow answers mean fewer requests, so the load drops by
itself); and coordinated omission.

### 03 · The blocked event loop

File: [`03-check-password.ts`](03-check-password.ts). Login checks the password with scrypt, on
purpose a slow hash (~20 ms of CPU). The function is `async`, and it still freezes the whole
server while users log in. Why does `async` not help here? Node's `crypto` has a version of
scrypt that runs somewhere else. Where?

Learn: the libuv thread pool (4 threads by default, `UV_THREADPOOL_SIZE`), and what else uses
it (`fs`, `dns.lookup`, `zlib`); `worker_threads` for your own CPU work; and
`perf_hooks.monitorEventLoopDelay()`, the one metric that shows a blocked loop in production.

### 04 · Holding a connection

File: [`04-pay-checkout.ts`](04-pay-checkout.ts). The pool has 2 connections in the test (a real
app has 10–20, and hundreds of requests). Every payment takes one, opens a transaction, locks
the row, and then waits 100 ms for the payment provider. Count how many payments can run at
once, and what a `SELECT 1` from another endpoint waits for.

The fix is not a bigger pool. Hold no connection and no transaction during a network call. Then
think about two payments of the same checkout at once: what makes sure it is marked paid once,
and why it is fine that both called the provider.

Learn: how to size a pool (Little's law again: RPS × the time a query holds a connection), why
Postgres itself has a limit (`max_connections`, each connection is a process), PgBouncer; and
the pool timeout (`connectionTimeoutMillis`), so a request fails fast instead of waiting forever.

### 05 · Single flight

File: [`05-single-flight.ts`](05-single-flight.ts). A cache in front of a heavy query, like the
event page in module 7. While the value is being loaded, the cache is empty, so 100 requests that
come at the same moment start 100 loads. That is the cache stampede from module 7. Make the
requests that come during a load wait for that same load. Look at what you store in the map.
And then: what happens to the next request if the load fails?

Learn: this is how DataLoader and React Query dedupe requests on the frontend; the same idea
across many servers needs a lock in Redis (module 7, task 05); and other answers to a stampede:
refresh before the TTL ends, or serve a stale value while one request refreshes it.

### 06 · Lab: k6 against your API

File: [`k6/events.js`](k6/events.js). No test: you run it and read the report.

```bash
brew install k6
pnpm db:up && pnpm api:dev                # in another terminal
k6 run exercises/10-load/k6/events.js
```

1. Run it as it is, one user for 10 s. Find `http_reqs` (RPS), `http_req_duration` (p90, p95)
   and `http_req_failed` in the report.
2. Do the two TODOs: `stages` to ramp the users up and down, and `thresholds`, so k6 exits with
   an error when p95 is over 200 ms or more than 1% of the requests fail. That is how a load
   test runs in CI.
3. Raise the users to 50, then 200. Watch where RPS stops growing and only latency grows. Then
   find out why: the API terminal, `pnpm db:psql` with
   `SELECT state, count(*) FROM pg_stat_activity GROUP BY state;`, and the CPU in Activity
   Monitor. Write down what you found: it is a ready answer for "tell me about a performance
   problem you solved".

Learn: load test vs stress test vs soak test vs spike test; why you never load-test production
without asking, and never from your laptop for real numbers (the generator is the bottleneck).

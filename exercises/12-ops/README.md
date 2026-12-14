# Module 12. Running it in production: logs, metrics, config and CI

Module 11 put the API in a container and on Kubernetes. Now it runs, and you are not watching it.
At 3 a.m. a user writes "I paid and got no ticket". To answer, you need three things the app
does not have yet: logs you can search, numbers that show when something goes wrong before the
users write, and a safe way to ship a fix. This module is those three, plus the config that
stops a broken deploy at the start instead of at the first request.

## How to work

```bash
pnpm test:ops             # all module 12 checks
pnpm test:ops 03          # one task (api/test/ops/03-*.ops-spec.ts)
```

Tasks 01–05 are plain functions and one YAML file, with tests; no database needed. Task 06 is a
lab: your workflow on real GitHub Actions, and the pieces of 01–03 inside the real API.

## Production in five ideas

**Three signals: logs, metrics, traces.** Logs answer "what happened to this request": one line
per event, with fields. Metrics answer "how is the system right now": numbers over time, cheap to
keep, the base for graphs and alerts. Traces answer "where did this request spend its time,
across services": a request id or a trace id ties them together. On the frontend you have the
same three: console and Sentry, Web Vitals, and the Network tab's waterfall.

**A log line is data, not a sentence.** It goes to a log system, and you query it: `level=error
AND orderId=42`. So it is one JSON object per line. Every line of one request carries the same
request id. And a log is read by many people for months: a password in a log is a leaked password.

**Metrics are counters, labelled.** `http_request_duration_seconds{route="/events/:id",
status="200"}`. Prometheus scrapes them from `/metrics` and stores one time series per set of
label values. Labels with unbounded values (a user id, a raw URL) create millions of series and
take the monitoring down. That is called cardinality.

**Alert on symptoms, not causes.** The four golden signals: latency, traffic, errors, saturation.
"p95 over 500 ms for 5 minutes" or "5xx over 1%" wakes someone up; "CPU at 80%" alone does not,
because users may not feel it. Same idea as module 10: an SLO in percentiles.

**Fail at the start, not at the first request.** A missing or wrong setting should stop the app
before it takes traffic: readiness never goes green, Kubernetes keeps the old pods (module 11),
the deploy stops. An app that starts with a default secret fails silently, or worse, works.

| Piece             | Without it                                                  | Task |
| ----------------- | ----------------------------------------------------------- | ---- |
| Structured logs   | you cannot search, errors log as `{}`, passwords in the log | 01   |
| A request id      | the lines of one request are lost among thousands           | 02   |
| Metrics           | you learn about an outage from users; or the metrics crash  | 03   |
| Config validation | a deploy with a missing secret starts and breaks later      | 04   |
| CI                | tests nobody runs, deploys of red builds, a token in git    | 05   |

## Tasks

### 01 · Structured logs

File: [`01-log.ts`](01-log.ts). `formatLog` writes one log line. The starter writes a sentence.
Make it one JSON object: `time`, `level`, `msg`, and the fields. Two more things break on real
data. Try `JSON.stringify(new Error('boom'))` in a Node REPL, and see what you get. And a field
named `password`, `token`, `authorization` or `cookie`, at any depth, must never reach the log.

Learn: log levels and what goes where (an error someone must look at vs a warning vs info); why
real apps use a logger library (pino, the fastest; Nest can use it through `nestjs-pino`); and why
the app writes to stdout and something else ships the logs (twelve-factor again: the container
does not know where its logs go).

### 02 · A request id

File: [`02-request-id.ts`](02-request-id.ts). A middleware gives every request an id, and any
code deeper down reads it with `getRequestId()`, so every log line can carry it. The starter
keeps the id in a module variable. Two requests at once: what does the first one read after an
`await`, when the second one has started meanwhile? Node has a tool for "a value that follows
this request through every `await`": look at `AsyncLocalStorage` in `node:async_hooks`.

Two more rules. If the caller sent an `x-request-id` (another service, a gateway), keep it: that
is how one id follows a request across services. But do not trust it blindly: accept only a short
id of letters, digits, `-` and `_`, otherwise make a new one. Think of what a header full of
newlines and HTML does in a log viewer.

Learn: distributed tracing (OpenTelemetry: a trace id plus a span per step, the `traceparent`
header); how React context solves the same "pass it down without props" problem on the frontend.

### 03 · Metrics

File: [`03-metrics.ts`](03-metrics.ts). Request durations as a Prometheus histogram. `render()`
is done; `observe()` has two bugs.

1. It labels by `path`. Count how many series the event pages make when users open a thousand
   different events. And what happens when a bot scans `/wp-admin`, `/.env` and ten thousand
   other URLs that match no route?
2. Prometheus buckets are cumulative: `le="0.25"` counts every request that took 0.25 s or
   less, faster ones included. The starter counts each request in one bucket only.

Learn: how Prometheus computes p95 from buckets (`histogram_quantile`), and why that, unlike
the p95s from module 10, can be summed across ten pods; counter vs gauge vs histogram; RED
(rate, errors, duration) for every endpoint.

### 04 · Configuration that fails fast

File: [`04-config.ts`](04-config.ts). `loadConfig` reads the environment. Keep the defaults for
development (no `NODE_ENV`). In production (`NODE_ENV=production`) there are no defaults:
`DATABASE_URL`, `JWT_SECRET` and `CORS_ORIGINS` must be set, and the error lists every missing
one at once, not one per deploy. An empty value is missing: that is what compose gives for
`${JWT_SECRET}` when `.env` has no such line (module 11). In production `JWT_SECRET` is at least
32 characters, and the error never prints it. `PORT` is a whole number from 1 to 65535, in any
environment: `Number('abc')` is `NaN`, and `listen(NaN)` does something you do not want.
`CORS_ORIGINS` is a list: trim the spaces, drop the empty ones.

Learn: schema validation for config (`zod`, `@nestjs/config` with `joi`); where secrets live in
production (a secret manager, a Kubernetes Secret, never the image).

### 05 · CI with GitHub Actions

File: [`ci.yml`](ci.yml). A workflow: on a push, install, test, deploy. Five problems:

1. It runs on every push to every branch, and not on pull requests, where a check is needed
   before the merge.
2. The tests need Postgres, and there is none. A job can start containers next to it:
   `services`. Use the same image and user as `docker-compose.yml`, map the port, and make the
   job wait until the database is healthy (`options: --health-cmd ...`).
3. `npm install -g pnpm` and `pnpm install`. CI must install exactly the lockfile, or fail. And
   it reinstalls everything on every run: `pnpm/action-setup` (pnpm 12.15.0, as in the
   Dockerfile) and `actions/setup-node` can cache the pnpm store.
4. `deploy` starts at the same time as `test` and does not care if the tests fail. It also runs
   for every branch. Deploy after the tests pass, and only for a push to `main`.
5. The deploy token is written in the file. The repository is public. GitHub has repository
   secrets: `${{ secrets.DEPLOY_TOKEN }}`.

Learn: branch protection (the PR cannot be merged while the check is red); why CI builds the
image once and every environment deploys that same image (module 11); environments with manual
approval for production.

### 06 · Lab: it runs for real

No test.

1. **CI on GitHub.** Copy your `ci.yml` to `.github/workflows/ci.yml`, without the `deploy` job
   (there is no server and no `deploy.sh`). Push a branch, open a pull request, and watch the
   Checks tab. Then break one test on purpose, push, and watch it go red. In the repository
   settings, add a branch protection rule for `main` that requires the check.
2. **The request id in the API.** In `app.setup.ts`, `app.use(requestId)`. Make
   `HealthController` log with `formatLog` and the id from `getRequestId()`. Stop Postgres,
   call `/health/ready` with `curl -H 'x-request-id: lab-1'`, and find `lab-1` in the log line.
3. **`/metrics` in the API.** A Nest interceptor that times each request and calls `observe()`
   with the route template (Nest has it on `req.route?.path`), and a `GET /metrics` that returns
   `render()` as `text/plain`. Run the k6 script from module 10, then `curl localhost:3000/metrics`
   and find your buckets.
4. **The config.** Call `loadConfig()` in `main.ts` before `NestFactory.create`, and start the
   API with `NODE_ENV=production` and no `JWT_SECRET`. It must refuse to start, with a clear
   message.

Write down what you did in step 2 and 3: "I added request ids and RED metrics to a NestJS API"
is a line for the CV, and a story for the interview.

Learn: Grafana on top of Prometheus; Sentry for frontend and backend errors; the next step after
this lab: a VPS (or Fly.io, Railway, Render), a domain with HTTPS, and a React frontend on top of
your API, the full stack.

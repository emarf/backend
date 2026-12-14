# Roadmap: frontend → fullstack

One end-to-end project — a **ticket sales service for events** (think Ticketmaster).
The domain is chosen on purpose: it naturally brings up all the hard backend topics —
complex reports, races for the last ticket, caching, queues, load.

Each module = theory + tasks + automated checks. You write the code, I review it.

Interview questions to practise go to [`interview/questions.md`](interview/questions.md), with the answer to
give and where the course covers it. At the end of every module: a short mock interview on that
module's questions from there, out loud, in English.

## Module 0. Environment ✅

- [x] Install Docker Desktop (or OrbStack)
- [x] Start Postgres with `docker compose up -d`
- [x] Connect to the database with `psql` and with a GUI (TablePlus / DBeaver)
- Understand: image vs container, volume, port, environment variables

## Module 1. SQL fundamentals ✅

- SELECT, WHERE, ORDER BY, LIMIT, NULL
- GROUP BY, aggregates, HAVING
- JOIN (INNER/LEFT), subqueries, CTEs (`WITH`)
- Window functions (`ROW_NUMBER`, `SUM() OVER`, `LAG`)
- 📁 `exercises/01-sql` (tasks 15–22: extra practice — keep solving them alongside module 3)

## Module 2. Schema design, migrations and Prisma ✅

- Primary/foreign keys, constraints (`UNIQUE`, `CHECK`, `NOT NULL`), `ON DELETE`
- Normalization, 1:N and N:M relationships
- Migrations (changing the schema without breaking production), baselining an existing database
- Prisma on top of the module 3 API: generated client, `Decimal`, interactive transactions
- 📁 `exercises/02-schema`, checks in `api/test/schema`

## Module 3. NestJS + Postgres: your first API ✅

- Modules, controllers, services, DI (this is where decorators come in)
- REST: the right methods and status codes (400, 409, 422…)
- DTO validation, error handling, pagination
- Database access: raw SQL via `pg` — the ORM comes in module 2, so you understand what it does under the hood
- 📁 `exercises/03-api`, code in `api/`

## Review 1 ✅

- Five short tasks that repeat the hard parts of modules 1–3 from a different angle
- 📁 `exercises/review-1`, checks in `api/test/review` (`pnpm test:review`)

## Module 4. Authentication and security ✅

- Password hashing, sessions vs JWT, refresh tokens
- Where to store a token and why httpOnly cookies
- CORS, CSRF, SQL injection — break it, then fix it
- 📁 `exercises/04-auth`, checks in `api/test/auth` (`pnpm test:auth`)

## Review 2 ✅

- Five short tasks that repeat module 4 from a different angle: a password change, IDOR,
  a webhook signature, a safe ORDER BY, and a code review of buggy auth code
- 📁 `exercises/review-2`, checks in `api/test/review-2` (`pnpm test:review2`)

## Module 5. Indexes and database performance ✅

- `EXPLAIN ANALYZE`: reading a query plan
- B-tree indexes, composite indexes, when an index does not help
- Generate millions of rows and make a slow query 100× faster
- The N+1 problem, keyset pagination
- 📁 `exercises/05-performance`, checks in `api/test/perf` (`pnpm test:perf`)

## Module 6. Transactions and concurrency ⭐ ✅

- ACID, isolation levels
- Task: two people buy the last ticket at the same time
- `SELECT ... FOR UPDATE`, optimistic locking, idempotent payments
- Deadlocks and lock order, write skew and `SERIALIZABLE` with retries
- 📁 `exercises/06-concurrency`, checks in `api/test/concurrency` (`pnpm test:concurrency`)

## Module 7. Redis ✅

- Caching (cache-aside, invalidation)
- Rate limiting
- Holding a seat for 10 minutes (TTL)
- Distributed locks
- 📁 `exercises/07-redis`, checks in `api/test/redis` (`pnpm test:redis`)

## Module 8. Kafka and async processing ✅

- Why queues: "paid → send an email, issue the ticket, update analytics"
- Producers, consumers, topics, partitions, consumer groups
- The Outbox pattern, at-least-once delivery
- 📁 `exercises/08-kafka`, checks in `api/test/kafka` (`pnpm test:kafka`)

## Module 9. Microservices and gRPC ✅

- RPC vs REST, Protobuf
- Extract the payment service and talk to it over gRPC
- Deadlines, retries, contract evolution, circuit breakers
- 📁 `exercises/09-grpc`, checks in `api/test/grpc` (`pnpm test:grpc`)

## Review 3. Interview gaps (next)

- Postgres under the hood: MVCC, `VACUUM`, `ANALYZE` and stale statistics, autovacuum per table
- Join algorithms (nested loop, hash, merge), and how to make less data go into a join
- Bulk loads: `COPY`, what indexes cost on insert, dropping and rebuilding them
- Materialized views for a result that is the same for every user
- Out-of-order events: a status as a state machine with allowed transitions
- RabbitMQ next to Kafka: a queue vs a log
- The list grows with every practice round: the ⚠️ entries in `interview/questions.md`

## Module 10. Load (RPS) ✅

- Load testing with k6
- Metrics: RPS, latency p50/p95/p99
- Find the bottleneck and remove it
- 📁 `exercises/10-load`, checks in `api/test/load` (`pnpm test:load`)

## Module 11. Docker Compose → Kubernetes ✅

- Your own Dockerfile, multi-stage builds
- The whole stack in compose: api + postgres + redis + kafka
- Kubernetes locally: Pod, Deployment, Service, ConfigMap, Secret
- Horizontal scaling
- 📁 `exercises/11-deploy`, checks in `api/test/deploy` (`pnpm test:deploy`)

## Module 12. Production: logs, metrics, config and CI

- Structured JSON logs without secrets, a request id through `AsyncLocalStorage`
- Prometheus metrics: histograms, labels and cardinality, RED and the golden signals
- Config that fails fast at the start
- CI with GitHub Actions: Postgres as a service, the lockfile, deploy only after green tests
- Lab: the workflow on real GitHub, request ids and `/metrics` in the API
- 📁 `exercises/12-ops`, checks in `api/test/ops` (`pnpm test:ops`)

## After the course

- A VPS (or Fly.io, Railway, Render), a domain with HTTPS
- A site for real users: connect a React frontend to your own API — the full stack

# Interview questions

Typical interview questions, with the answer to give. Every entry says where the course
covers it, or marks it as a gap. Before an interview, cover the answers and say each one out
loud: in English, in under a minute, with one concrete example.

- 📚 the course covers it: re-read that module
- ⚠️ a gap: nothing in the course yet

## 1. Your project

### What is your latest project: the stack, the main database, the biggest table, how many rows?

Prepare this one in advance. It is the first question, and it sets the tone. Use the ticket
service from this course: you built every part of it.

> A ticket sales service, like Ticketmaster. NestJS and TypeScript, Postgres through Prisma,
> Redis for caching, rate limits and seat holds, Kafka for events after a payment. The biggest
> table is `tickets`: millions of rows (check with `SELECT count(*)` before you say a number).
> The hard parts were the race for the last seat and a report that went from seconds to
> milliseconds with the right index.

Say the size of the data and one problem you solved. "I don't know" here sounds like you have
no project.

_Practised: 2026-11-30._

## 2. Queues and delivery

### Kafka or RabbitMQ for a new project, and why? · 📚 module 8 · ⚠️ RabbitMQ

> Kafka is a log: messages stay after they are read, every consumer group has its own offset,
> you can replay from any point, and the order holds inside a partition. RabbitMQ is a queue: a
> message is deleted after the ack, routing is flexible (exchanges, routing keys), and it has
> per-message retries and dead-letter queues out of the box. I take Kafka for event streams
> that several services read, or that I need to replay. I take RabbitMQ for a job queue:
> "send this email", "resize this image".

_Practised: 2026-11-30._

### How are their delivery guarantees different? · 📚 module 8

> By default both give at-least-once, if you use them right. In Kafka the consumer commits its
> offset after it handles the message. In RabbitMQ it sends the ack after it handles the
> message. A crash before the commit or the ack means the message comes again.

_Practised: 2026-11-30._

### At-most-once, at-least-once, exactly-once: what are they, with examples? · 📚 module 8

> At-most-once: commit first, then handle. A crash loses the message. Fine for metrics or
> logs. At-least-once: handle first, then commit. A crash brings a duplicate. That is the
> default for almost everything. Exactly-once in practice means at-least-once plus an
> idempotent handler. Kafka has transactions, but they cover only Kafka itself: the moment you
> write to a database or call an API, you need idempotency.

_Practised: 2026-11-30._

### The same message comes twice. How do you make the handler idempotent? And with two workers? · 📚 module 8, task 04

> A `processed_messages` table with the message id as the primary key. I insert into it in the
> same transaction as the business change, with `ON CONFLICT DO NOTHING`. If no row was
> inserted, it is a duplicate, and I skip it. Two workers at once are covered by the same
> constraint: the second insert waits for the first transaction and then gets a conflict. On
> top of that, Kafka keys by entity id put all the messages of one entity on one partition,
> and so on one worker.

_Practised: 2026-11-30._

## 3. Payments and webhooks

### A payment provider sends the same webhook twice. What do you do? · 📚 module 6, task 05

> The provider's event id is the idempotency key, with a unique constraint on it. The first
> webhook inserts it and changes the balance, in one transaction. The second one hits the
> constraint and returns 200 without doing anything. Return 200 for a duplicate, or the
> provider keeps retrying.

You answered this one well.

_Practised: 2026-11-30._

### The "approved" webhook comes before "created". What do you do? · ⚠️ gap

> The payment status is a state machine with allowed transitions: created → approved →
> refunded. An event that does not fit the current state is not applied blindly. Either I
> store it and apply it when the earlier event arrives, or I ask the provider's API for the
> current state and take that as the truth. A transition backwards (approved → created) is
> never allowed: `UPDATE ... WHERE status IN (allowed previous states)`.

_Practised: 2026-11-30._

### How do you never credit a balance twice when two workers handle the same payment? · 📚 module 6

> Three layers. A conditional update: `UPDATE payments SET status = 'credited' WHERE id = $1
AND status = 'approved'`, and only the worker that got `rowCount = 1` credits. A unique
> entry in the ledger (one credit row per payment id). And all of it in one transaction.

Careful with the names: **pessimistic** locking blocks the second worker, **optimistic** lets
both run and fails one of them at the write.

_Practised: 2026-11-30._

### Pessimistic vs optimistic locking: how does each work, and when do you use which? · 📚 module 6, tasks 03–04

> Pessimistic: `SELECT ... FOR UPDATE` locks the row, and the second transaction waits until
> the first one commits. Good when conflicts are frequent and short. Optimistic: a `version`
> column. Read it, then `UPDATE ... SET version = version + 1 WHERE id = $1 AND version = $2`.
> Zero rows updated means somebody was first: reload and retry, or tell the user. Good when
> conflicts are rare, or when the "transaction" is a human editing a form for minutes and you
> cannot hold a lock that long.

You had the "when" right and missed the "how". Always say the SQL.

_Practised: 2026-11-30._

## 4. Postgres performance

### A leaderboard query went from 100 ms to 10 s, and the result is the same for every user. What do you do? · 📚 module 5, module 7 · ⚠️ materialized views

> First `EXPLAIN ANALYZE` to see why it got slow: a lost index, stale statistics, more data.
> But the key fact is that the result is the same for everyone, so it should not run once per
> request at all. Cache it in Redis with a TTL, or make it a materialized view with
> `REFRESH MATERIALIZED VIEW CONCURRENTLY` on a schedule. Then the query runs once a minute,
> not a thousand times a second.

"The same for all users" in a question is always a hint: cache it.

_Practised: 2026-11-30._

### What do you look at in `EXPLAIN ANALYZE`? · 📚 module 5

> The scan type of each table (Seq Scan, Index Scan, Index Only Scan, Bitmap). Estimated rows
> vs actual rows: a big difference means stale statistics, and the planner picks a bad plan.
> `loops`: a node that runs 10,000 times is a nested loop gone wrong. The time of each node, to
> find the one that eats the total. And `Buffers` (with `EXPLAIN (ANALYZE, BUFFERS)`): reads
> from disk vs from the cache.

_Practised: 2026-11-30._

### A join is slow. How do you see it, and how do you make less data go into the join? · ⚠️ gap

> In the plan: a Nested Loop over many rows, or a big gap between estimated and actual rows
> under the join. Postgres has three join algorithms: nested loop (good for few rows with an
> index on the inner side), hash join (big unsorted inputs), merge join (both inputs sorted).
> To shrink the input: filter before the join (`WHERE` on each side, or aggregate in a CTE or
> subquery first, then join the small result), select only the columns you need, and index the
> join key.

_Practised: 2026-11-30._

### The same query does a Seq Scan for this week's data and an Index Scan for older data. Why? · ⚠️ gap

> Stale statistics. The planner thinks there are almost no rows for this week, because
> `ANALYZE` has not run since they were inserted. It guesses wrong in both directions. Fix:
> run `ANALYZE` on the table, and tune autovacuum to analyze it more often
> (`autovacuum_analyze_scale_factor` per table). A typical case: a big, append-only table where
> the newest rows are the ones everybody queries.

_Practised: 2026-11-30._

### You insert a million rows in a batch. When are the indexes updated? How do you make it faster? · ⚠️ gap

> Every index is updated for every row, inside the same statement. Five indexes mean six
> writes per row. To make it faster: `COPY` instead of `INSERT` (one stream, no per-statement
> overhead), or at least multi-row `INSERT`s in big transactions. For a really big load into a
> table nobody reads yet: drop the indexes, load, create them again (one sorted build is much
> faster than a million inserts into a B-tree). Then run `ANALYZE`.

_Practised: 2026-11-30._

### What do automatic `VACUUM` and `ANALYZE` do? · ⚠️ gap

> Postgres never updates a row in place (MVCC): an `UPDATE` writes a new version, and the old
> one stays as a dead row for transactions that may still see it. `VACUUM` cleans the dead rows
> up, so the space is reused, and the table and its indexes do not bloat. `ANALYZE` samples
> the table and updates the statistics the planner uses to estimate row counts. Autovacuum does
> both in the background, on by default. It starts when a share of the table has changed
> (20% for vacuum, 10% for analyze by default), and you tune it per table for big, busy
> tables.

_Practised: 2026-11-30._

## 5. Diagnostic mock interview, modules 1–10

A first pass over the whole course, one or two questions per module. ✅ solid, 🟡 the idea is
there but the answer lacks the mechanism or an example, ❌ forgotten. Ask the ❌ again in two or
three days, then the 🟡.

### `WHERE` vs `HAVING`, with an example · 📚 module 1 · 🟡

> `WHERE` filters rows before grouping, so it cannot use aggregate functions. `HAVING` filters
> groups after `GROUP BY`, so it can. Venues in Berlin with more than 10 events:
> `WHERE v.city = 'Berlin' GROUP BY v.name HAVING count(*) > 10`. Put every filter you can into
> `WHERE`: less data goes into the grouping.

### `LEFT JOIN` users to orders, then `WHERE o.status = 'paid'`: what happens? · 📚 module 1 · ❌ → ✅

> The users with no orders disappear. For them `o.status` is `NULL`, `NULL = 'paid'` is not true,
> so `WHERE` drops the row, and the `LEFT JOIN` silently becomes an inner join. Move the
> condition into `ON`: `LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'`.

### Why money is never a `float` · 📚 module 2 · 🟡 → ✅

> Float is binary, and most decimal fractions have no exact binary form: `0.1 + 0.2` is
> `0.30000000000000004`. The errors add up over many orders. Money is integer cents (exact,
> fast) or `numeric` (exact decimal). In Node, `pg` returns `numeric` as a string.

### The same seat must never be sold twice · 📚 module 2, module 6 · 🟡 → ✅

> A unique constraint on `(event_id, seat)`, and 409 on a conflict. A check in code is
> check-then-act: two requests both see the seat free and both insert, and with several API
> instances no in-memory lock helps. For an existing row: `SELECT ... FOR UPDATE` (locks that row,
> not the table) or a conditional `UPDATE ... WHERE status = 'free'` and `rowCount`.

### Dependency injection in NestJS · 📚 module 3 · 🟡

> A class declares its dependencies in the constructor, and the Nest container creates them and
> passes them in, as singletons by default. One shared resource (ten `new Pool()` calls would be
> ten pools), easy tests (pass a fake), configuration in one place (`providers`, `exports`,
> `imports`). Like React Context for a store.

### Status codes: invalid body, not logged in, not your order, email taken · 📚 module 3, module 4 · 🟡 → ✅

> 400, 401 ("not authenticated", despite the name), 403 (or 404, so ids do not leak), and 409
> Conflict for the taken email: the request is valid but clashes with the unique constraint.

### How do you store passwords? Why not SHA-256, and what is a salt for? · 📚 module 4 · 🟡 → ✅

> A slow hash on purpose (scrypt, bcrypt, argon2): SHA-256 is fast, a GPU does billions per
> second. A random salt per user, stored with the hash, so the same password gives different
> hashes and precomputed tables are useless. Compare with `timingSafeEqual`; the same 401 for a
> wrong email and a wrong password.

### JWT vs sessions, and logout or ban with JWT · 📚 module 4 · 🟡 → ✅

> Sessions are stateful: looked up on every request, revoked instantly. JWT is stateless: only the
> signature is checked, so it cannot be revoked before it expires. Short access tokens (5–15
> min), refresh tokens stored in the database and deleted on a ban; a denylist in Redis for an
> instant ban, at the cost of a lookup again.

### What is an index, what does it cost, when not to add one? · 📚 module 5 · 🟡 → ✅

> A separate sorted structure, usually a B-tree: about 20 steps for a million rows instead of a
> Seq Scan. Every insert, and every update of an indexed column, writes to each index, plus disk
> space. Not for small tables, low-cardinality columns like `status` (a partial index instead),
> write-heavy tables. Decide with `EXPLAIN ANALYZE`.

### The N+1 problem · 📚 module 5 · 🟡 → ✅

> One query for a list, then one per item: 50 orders, then the tickets of each, 51 round trips.
> Fix with a `JOIN`, or two queries with `WHERE order_id = ANY($1)` grouped in code (Prisma
> `include`, DataLoader). In the logs: the same query again and again with another id.

### Lost update, and two ways to prevent it · 📚 module 6 · 🟡

> Both requests read 100, both write 150, one top-up is gone. Fixes: the math in SQL
> (`balance = balance + 50`), `SELECT ... FOR UPDATE` in a transaction, or a `version` column and
> retry on zero rows updated. The same mechanisms answer every "two requests change one row".

### Two transfers A→B and B→A at once, both with `FOR UPDATE` · 📚 module 6 · ❌ → ✅

> A deadlock: each holds one row and waits for the other. Postgres aborts one after about a
> second. Lock rows in a fixed order (`ORDER BY id FOR UPDATE`), and retry on a deadlock error.

### A payment request times out and the client retries · 📚 module 6, module 9 · 🟡 → ✅

> An idempotency key, made by the client once, sent again on every retry. Stored with a unique
> constraint and the result: a retry gets the saved result. 409 while the first is still
> running, 422 for the same key with another body. Pass the key to the provider too.

### Cache-aside, and keeping a changed title out of the cache · 📚 module 7 · ❌ → ✅

> Read: cache, on a miss the database, then set with a TTL. Write: update the database, then
> delete the key, after the commit. Delete, not set: concurrent setters can leave a stale value
> forever. The TTL is the safety net. Single flight for hot keys.

### Hold a seat for 10 minutes · 📚 module 7 · 🟡 → ✅

> `SET hold:event:7:seat:42 <userId> NX EX 600`. `NX`: only one user gets `OK`. `EX`: Redis
> deletes it itself. The user id as the value, so only the holder can release or pay. The sale
> itself still goes to Postgres with the unique constraint.

### Save an order and send `order.paid`: why not one after the other? · 📚 module 8 · ❌ → ✅

> No transaction spans Postgres and Kafka: a crash between them loses the event, or announces a
> payment that never happened. Outbox: the event goes into an `outbox` table in the same
> transaction; a relay sends unsent rows and marks them. At-least-once, so the consumer is
> idempotent (`processed_events`).

### How does Kafka keep the order of one order's events, and what breaks it? · 📚 module 8 · ❌ → ✅

> Order holds only within a partition. Key by order id: the partition is a hash of the key, so
> one order's events stay in one partition. Broken by: no key, adding partitions (`hash % N`
> changes), parallel handling within a partition, retrying a message out of band.

### Deadlines, and retrying `DEADLINE_EXCEEDED` for a payment · 📚 module 9 · 🟡

> Without a deadline, calls to a hung service pile up until the caller falls over: a cascading
> failure. A deadline is a point in time, passed on down the chain. After `DEADLINE_EXCEEDED` the
> outcome is unknown, the charge may be done: retry only with the same idempotency key.

### Circuit breaker: three states, and why it helps the failing service · 📚 module 9 · ❌

> Closed: calls go through, failures counted. Open after N service failures in a row: every
> call fails at once for a cooldown. Half-open: one trial call; success closes, failure opens
> again. The caller fails fast and can show a fallback; the failing service gets silence to
> recover instead of the full load plus retries.

### Average 90 ms, users say it is slow · 📚 module 10 · ✅

> The mean hides the tail: look at p95 and p99 per endpoint and the error rate. Then find where
> the time goes: `pg_stat_activity`, `EXPLAIN ANALYZE`, event loop delay, pool wait time.

_Practised: 2026-12-05. Score: ✅ 1, 🟡 13, ❌ 6._

## 6. Mock interview, 2026-12-06: answers polished until ✅

Each answer was reworked in rounds until it was interview-ready. The marks show where it
started. Re-asked ❌ from the diagnostic: outbox, Kafka order, cache-aside, deadlock, circuit
breaker, now all ✅ after polishing.

### What is the event loop, why can one thread serve thousands of connections, what breaks it? · Node · 🟡 → ✅

> Node runs JavaScript on one thread. The event loop takes the callbacks of operations that have
> finished (a database response, a timer) from its queues and runs them one at a time. Node never
> waits for I/O itself: network I/O is handed to the operating system, files, DNS and crypto to
> libuv's thread pool, and the thread serves other requests meanwhile. Synchronous CPU work (a
> sync hash, a big `JSON.parse`) blocks everything, so it goes to async APIs or `worker_threads`.
> One process uses one core, so production runs several processes behind a load balancer.

### Microtasks vs macrotasks: `setTimeout`, a promise, `nextTick`, `console.log` · Node · 🟡 → ✅

> After the synchronous code, Node empties the `nextTick` queue, then the promise queue
> completely, then takes the next macrotask (timers, I/O, `setImmediate`). So: sync, nextTick,
> promise, timeout. A recursive `nextTick` or promise chain starves the loop; `setImmediate`
> yields.

### NestJS: modules, controllers, providers, and DI · Nest · 🟡 → ✅

> A module groups controllers and providers, and exports a provider for other modules that import
> it. Controllers are thin: read the request, call a service, return the response. Services hold
> the business logic and data access, so they are testable and reusable from queues or cron. A
> class declares its dependencies in the constructor, and the container creates and passes them
> in, as singletons by default: one shared pool, and mocks in tests.

### NestJS request lifecycle · Nest · 🟡 → ✅

> Middleware (raw request: cookies, CORS, logging) → guards (authentication and authorization,
> 401/403) → interceptors before (timing, caching) → pipes (validate and transform input, 400) →
> the handler → interceptors after (map the response). Exception filters turn an error thrown at
> any step into a response.

### From one instance to ten: what must be true, what breaks? · scaling · ❌ → ✅

> The app must be stateless. In-memory cache, rate limits and sessions move to Redis, files to
> object storage. Pools × instances must fit `max_connections` (or PgBouncer). Timers inside the
> app run ten times: a single worker, a CronJob or a Redis lock. Health checks and graceful
> shutdown so the balancer only routes to ready instances.

### Why is `OFFSET` slow on deep pages, and what instead? · Postgres · 🟡 → ✅

> The database reads and throws away all skipped rows, and new rows shift pages (duplicates,
> misses). A cursor: the client sends the last `(created_at, id)`, the query takes
> `WHERE (created_at, id) < ($1, $2) ORDER BY ... LIMIT 20`, and an index on `(created_at, id)`
> seeks straight there. `id` breaks ties. Trade-off: no jump to page 500, usually no total.

Skipped: liveness vs readiness (module 11 not done yet; now in section 8). JWT vs sessions went 🟡 → ✅: name
stateless vs stateful, store refresh tokens and delete them on a ban, and give a reason for the
choice.

## 7. System design, 2026-12-06: ticket sales for a stadium (unfinished)

> 60,000 seats, 500,000 people at 10:00, a seat map, a 10-minute hold, payment by Stripe, a
> ticket by email.

Done so far, with the answer to give:

- **Questions first.** Scope (only buying, no refunds), the hold time, a ticket limit, how fresh
  the map must be, what is worse (downtime or a seat sold twice: the second), payments in-house
  or Stripe. Missed: bots and fairness.
- **Estimates.** 500,000 people refreshing every 5 s ≈ 100,000 reads/s of the map. At most
  60,000 sales. Two different problems: read volume, and write contention on hot seats.
- **Reads.** The map is the same for everyone and may be a second stale: CDN with
  `max-age=1` → API memory with single flight → about 10 queries/s to Postgres. A stale map
  never sells a seat twice: the hold checks real data. Polling over SSE here: simpler, and a
  second of delay is allowed.
- **Holds.** In Postgres, one conditional update, no cron:
  `UPDATE seats SET status = 'held', held_by = $2, held_until = now() + interval '10 minutes'
WHERE id = $1 AND (status = 'free' OR (status = 'held' AND held_until < now()))`.
  One winner, nobody waits (`FOR UPDATE` would queue everyone on a hot row). Redis `SET NX EX`
  only if the write rate outgrows Postgres; the sale stays in Postgres either way.
- **Payment.** The Stripe session expires with the hold. The webhook marks the seat sold only
  `WHERE status = 'held' AND held_by = $2`; zero rows means refund. The Stripe event id is a
  primary key in the same transaction, a duplicate gets 200; verify the signature.

Next time: bots and a waiting room, sending 60,000 ticket emails (a queue), then the whole
design said out loud in ten minutes.

## 8. Module 11: deploy, with two stories from the lab (2026-12-11)

Not asked in a mock yet. The two stories are real: say the numbers.

### Story: a bug you found · 📚 module 11

> I tested a database outage on Kubernetes. Readiness was correct, the pods went not-ready, but
> they also restarted with an error. `kubectl logs --previous` showed an unhandled `'error'`
> event from the `pg` pool: on shutdown Postgres closes idle connections, the pool emits
> `'error'`, and an EventEmitter with no error listener crashes Node. I added a listener that
> logs it; the pool drops the dead connection and reconnects by itself. I repeated the test:
> not-ready during the outage, ready again after, zero restarts.

Rule behind it: every long-lived EventEmitter (pool, socket, stream, Kafka client) needs an
`'error'` listener.

### Story: scaling, and why it was not linear · 📚 modules 10–11

> The k6 script from module 10 against the API on Kubernetes in Docker Desktop, 50 users. One pod
> with a 500m CPU limit: 2,300 RPS, p95 64 ms. Three pods: 5,400 RPS, ×2.35, not ×3, because the
> pods, k6 and Postgres shared one laptop and each pod had its own in-memory cache. One pod with a
> full core: 4,300 RPS and p95 halved, so the limit was the bottleneck (CPU throttling). Laptop
> numbers show ratios, not real capacity.

### Liveness vs readiness · 📚 module 11

> Liveness: is the process stuck? If not, Kubernetes restarts it, so it checks no dependencies.
> Readiness: can it take traffic now? If not, the Service stops routing to it, nobody restarts
> it; it checks the database. Database in liveness means a database outage restarts every pod in
> a loop, and restarts do not fix the database. A startup probe covers slow boots.

### Graceful shutdown · 📚 module 11

> On SIGTERM: stop accepting connections (`server.close`), let requests in flight finish, then
> close the pool and exit 0. A safety timer exits 1 before the grace period ends and SIGKILL
> comes. In production, wait a few seconds first: the Service removes the pod with a delay.

### How do you build a Node image? · 📚 module 11

> Multi-stage: build with all dependencies, run from a slim stage with production dependencies
> and `dist` only. A `.dockerignore` (allowlist) keeps `.env`, `.git` and local `node_modules`
> out. Copy the lockfile and install before copying the code, so a code change reuses the
> dependency layer. A non-root user. `CMD ["node", "dist/main.js"]` in exec form, so node is
> PID 1 and gets SIGTERM; a shell or `pnpm` in between does not pass it on. In the lab:
> 794 MB → 114 MB.

### Compose: how does the API find Postgres, and wait for it? · 📚 module 11

> `localhost` in a container is the container itself; services on one compose network reach each
> other by service name (`postgres:5432`). `depends_on` only orders the start: use
> `condition: service_healthy` with the database healthcheck. It does not help if the database
> dies later; readiness and reconnects do. Secrets come from the environment (`${JWT_SECRET}`),
> never from a file in git.

### Requests vs limits, and why memory kills but CPU slows · 📚 module 11

> The scheduler places a pod by its requests. Over the CPU limit the container is throttled:
> CPU is time and can be shared out. Over the memory limit it is OOMKilled: memory already in
> use cannot be taken back. One Node process uses about one core for JavaScript, so scale Node
> by pod count, not by a bigger CPU limit.

### Why 3 replicas, and how does a rolling update avoid downtime? · 📚 module 11

> One replica means downtime on every crash, deploy or node drain. Two can both be gone at once
> (one updating, one crashed); three keep one. A rolling update starts new pods and removes old
> ones only after the new ones are ready, so readiness is what makes it zero-downtime. The old
> ReplicaSet stays for `kubectl rollout undo`.

### Secrets in Kubernetes · 📚 module 11 · ⚠️ vaults

> The manifest only names the Secret and key (`secretKeyRef`); the value lives in the cluster.
> A Secret in git is still a leak: it is only base64. Sealed Secrets, External Secrets or a
> vault.

## 9. Mock interview, 2026-12-14: 20 questions, polished until ✅

Old ❌ and 🟡 from the diagnostic were re-asked; their marks in section 5 are updated. Start:
✅ 3, 🟡 13, ❌ 4. After polishing: ✅ 18, 🟡 1, ❌ 1. Retained from 2026-12-06: cache-aside,
deadlock, the event loop order. Lost and relearned: outbox ("consumer", not "user"), the Kafka key
(the order id, not the event id).

Next mock, first: graceful shutdown with PID 1, and the Docker image.

### Graceful shutdown, and why `CMD ["node", ...]` · 📚 module 11 · ❌

> On SIGTERM the server stops taking new connections, finishes the requests in flight, closes
> the pool and exits 0. A timer exits 1 if something hangs, before SIGKILL. The CMD starts node
> directly, so node is PID 1 and gets SIGTERM; `pnpm start` does not pass it on.

### How do you build a small and safe Node image? · 📚 module 11 · 🟡

Said: slim base, multi-stage, production dependencies, `.dockerignore`, non-root user. Missing:
layer caching (install before copying the code) and the exec-form `CMD` (see above).

### The libuv thread pool, and 100 `scrypt` calls at once · 📚 module 10 · ❌ → ✅

> Sockets do not use it, the OS handles them. 4 threads by default (`UV_THREADPOOL_SIZE`) for
> what the OS cannot do asynchronously and heavy work: fs, `dns.lookup`, zlib, crypto. 4 run, 96
> wait, the last one after about 25 × 20 ms = 500 ms. The queue is shared: every thread pool
> operation waits behind them, while the event loop and the network keep working.

### A dependency slows from 200 ms to 2 s at the same 100 RPS · 📚 modules 9–10 · ❌ → ✅

> Little's law: 100 × 0.2 s = 20 requests in flight, 100 × 2 s = 200. They hold memory and pool
> connections, the pool is shared, so every endpoint waits: a cascading failure. Protection:
> timeouts, a circuit breaker, a pool timeout, and no database connection held during a network
> call.

### Liveness vs readiness, with the database in liveness · 📚 module 11 · 🟡 → ✅

Answer in section 8. Say "all pods" restart, and "I tested it: zero restarts".

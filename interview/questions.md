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

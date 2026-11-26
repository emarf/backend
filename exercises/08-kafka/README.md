# Module 8. Kafka and async processing

A user pays for an order. After that, three things must happen: send the tickets by email,
issue the tickets, update the analytics. If the payment endpoint does all three itself, it is
as slow as the slowest of them and fails when any of them fails. A slow mail server becomes a
failed payment. So the endpoint does only its own job: it records the payment and publishes
one event, "order 42 is paid". Every other service reads that event when it can, at its own
speed, and retries on its own.

That is what a queue gives you. This module is five places where it goes wrong: events in the
wrong order, events lost between Postgres and Kafka, events sent twice, the same email sent
twice, and an event skipped after an error.

## How to work

```bash
pnpm db:up                # starts Kafka next to Postgres and Redis (the first start takes ~20 s)
pnpm db:lab               # once: adds the module 8 lab tables (lab.outbox, lab.processed_events, lab.emails)
pnpm test:kafka           # all module 8 checks (~5 s when they pass, ~45 s while 05 still fails)
pnpm test:kafka 03        # one task (api/test/kafka/03-*.kafka-spec.ts)
pnpm kafka:sh             # a shell in the Kafka container, in the folder with its CLI tools
```

The client is [`@confluentinc/kafka-javascript`](https://github.com/confluentinc/confluent-kafka-javascript),
Confluent's official Node client. Its API copies KafkaJS, the library most tutorials use,
which nobody has maintained since 2023. [`kafka.ts`](kafka.ts) creates the client and holds
the types every task shares: `OrderPaid` is the event, and `Publisher` is a producer reduced
to `send`. Tasks get a `Publisher`, so a test can hand in one that fails on purpose.

Tasks 02 to 04 work with Postgres more than with Kafka. That is normal: most bugs around a
queue sit at its edges, where your database meets it.

## Kafka in six ideas

**A topic is a log, not a queue.** A message is appended to the end and stays there for days,
whether somebody has read it or not. Reading does not delete it. Every reader keeps its own
place in the log, a number called the **offset**.

**A topic is split into partitions.** Each partition is a separate log with its own offsets.
Order is guaranteed **inside one partition only**. Two messages in different partitions can
be read in any order.

**The key picks the partition.** Kafka hashes the key, and the same key always goes to the
same partition. So all events of order 42, keyed `"42"`, stay in order. A message with no key
goes to any partition.

**A consumer group shares the work.** Consumers with the same `groupId` split the partitions
between them: 3 partitions and 3 consumers give each one a partition. A fourth consumer in the
group sits idle. Another group gets **every** message again, from its own offsets. The email
service and the analytics service are two groups, and each reads the whole topic.

**A consumer commits its offset.** "I am done up to message 17." After a restart it goes on
from the last committed offset. Commit before the work is done and a crash loses a message.
Commit after it and a crash brings the message back a second time. That is
**at-least-once delivery**, the usual choice. So every consumer must survive a duplicate.

**Kafka and Postgres share no transaction.** You cannot commit to both at once. Any code that
writes to Postgres and then sends to Kafka can stop in between. Task 02 is about exactly this.

| Problem                             | Fix                                       | Task |
| ----------------------------------- | ----------------------------------------- | ---- |
| Events of one order out of order    | the order id as the key                   | 01   |
| Order paid, event lost (dual write) | transactional outbox                      | 02   |
| Two relays send one row twice       | `FOR UPDATE SKIP LOCKED`, mark after send | 03   |
| The same event, two emails          | an idempotent consumer                    | 04   |
| An error skips an event             | let it throw, read from the beginning     | 05   |

## Try it by hand first

Open `pnpm kafka:sh` in three windows. In the first one, create a topic and start a producer
that reads `key:value` lines:

```bash
./kafka-topics.sh --bootstrap-server localhost:9092 --create --topic demo --partitions 3
./kafka-console-producer.sh --bootstrap-server localhost:9092 --topic demo \
  --reader-property parse.key=true --reader-property key.separator=:
```

In the second and the third, start two consumers **in the same group**:

```bash
./kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic demo --group emails \
  --formatter-property print.partition=true --formatter-property print.key=true
```

Now type in the producer: `o1:created`, `o2:created`, `o1:paid`, `o3:created`, `o1:refunded`.
Watch which window gets what. Every `o1` event goes to the same window, in order. Stop one
consumer (Ctrl+C) and type more: after a few seconds the other one takes over its partitions.
That is a **rebalance**.

Then see where the group stands:

```bash
./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group emails
```

`CURRENT-OFFSET` is what the group has committed, `LOG-END-OFFSET` is the end of the
partition, and `LAG` is the difference, the work still waiting. Lag that keeps growing is the
first thing you watch for a consumer in production.

Last, start a consumer with `--group analytics --from-beginning`. It gets every message,
including the ones the `emails` group has already read.

## Tasks

### 01 · Keys and partitions

File: [`01-publish.ts`](01-publish.ts). The starter sends every event with no key, so `created`,
`paid` and `refunded` of one order land in different partitions. A consumer can then see
`refunded` before `paid`. Fix it so that the events of one order always stay in order, and
the events of different orders still spread over all partitions.

Learn: why the order holds only per key and never for the whole topic; why the number of
partitions caps how many consumers in one group can work at once; and what happens to the
order of keys if you add partitions to a live topic.

### 02 · The transactional outbox

File: [`02-pay-order.ts`](02-pay-order.ts). The starter marks the order paid and then sends
`OrderPaid` to Kafka. That is a **dual write**, two systems with no shared transaction:

- Kafka is down: the order is paid, the send throws, and the event is gone. The client gets a
  500 and retries. The order is no longer pending, so the retry answers `not_pending`, and
  nobody ever sends the tickets.
- Swap the two steps and the opposite breaks: the event is out, then the UPDATE fails, and
  the tickets go out for an order that was never paid.

The fix is to stop writing to Kafka here at all. Write the event into the `lab.outbox` table,
**in the same Postgres transaction** as the UPDATE. Now the order and its event are committed
together or not at all. Sending the outbox to Kafka is a separate job, task 03.

Learn: why this is the standard answer to "how do you update the database and publish an
event reliably"; what change data capture is (Debezium reads the Postgres WAL instead of a
relay polling the table); and why the payload carries an `eventId` of its own.

### 03 · The outbox relay

File: [`03-relay-outbox.ts`](03-relay-outbox.ts). A background job takes unsent rows from the
outbox, sends them, and marks them sent. The starter has two bugs:

1. It marks the rows sent **before** it sends them. Kafka fails, and the rows are marked sent
   but never went out. Which order of the two steps loses nothing? And what does your order
   do when it crashes between them?
2. Two relays run at once (two app servers), both read the same rows, and both send them.

For bug 2 you need a lock on the rows a relay works on. But a plain `FOR UPDATE` makes the
second relay wait for the first one, and then it gets nothing anyway. Postgres has a version
of `FOR UPDATE` for exactly this case, a job queue: look up `SKIP LOCKED`.

```sql
-- A (psql)                                  -- B (psql)
BEGIN;                                       BEGIN;
SELECT id FROM lab.outbox WHERE sent_at IS NULL
ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED;
                                             SELECT id FROM lab.outbox WHERE sent_at IS NULL
                                             ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED;
                                             -- no wait: B gets the next rows, not A's
```

(Add a few rows first: `INSERT INTO lab.outbox (topic, key, payload) SELECT 'order.paid', g::text, '{}' FROM generate_series(1, 5) g;`)

The relay holds its transaction open while it sends. In module 6, task 05 you learned not to
hold a transaction around a network call. Here it is a trade-off you take on purpose: the
call is short, the lock is what stops the other relays, and `SKIP LOCKED` means nobody waits
for it.

Learn: why even a correct relay can send a row twice (it sends, then crashes before
`COMMIT`), and why that is fine: task 04 is the other half of the deal.

### 04 · An idempotent consumer

File: [`04-handle-order-paid.ts`](04-handle-order-paid.ts). The email service gets `OrderPaid`
and sends the tickets. Kafka delivers at least once, and the relay may send twice, so the same
event can come several times, even at the same moment. The starter sends an email every time.

The idea is the one from module 6, task 05: remember what you have already done, and let a
constraint decide who is first. `lab.processed_events` has the event id as its primary key.
Mark the event and do the work **in one transaction**: if the email fails, the mark must be
gone too, or the retry thinks the event is done.

Learn: why you dedupe by `eventId` and not by `orderId`; what changes when the side effect is
outside your database (a real email provider): you pass the `eventId` to it as an idempotency
key; and why "exactly once" in Kafka marketing means "at least once + idempotent consumers"
the moment a second system is involved.

### 05 · An at-least-once worker

File: [`05-start-worker.ts`](05-start-worker.ts). The worker that wires the topic to the
handler from task 04. The starter has two bugs:

1. A brand-new group starts reading from the **end** of the topic, so every event sent before
   the first deploy of the worker is never read. Look for the consumer option that tells a new
   group where to start (in Kafka itself it is `auto.offset.reset`).
2. It catches every error in `eachMessage`, logs it, and goes on. The client then commits the
   offset, and the failed event is skipped forever. The mail server was down for a minute, and
   those customers never get their tickets.

When `eachMessage` throws, the client does not commit. It seeks back and delivers the same
message again. That is at-least-once, and task 04 makes the repeat harmless.

Learn: what a poison message is (one that fails every time, so it blocks its partition
forever), and the usual answer: retry a few times, then move it to a dead-letter topic and
alert; and why the order inside a partition is the reason a worker cannot simply skip a
message and come back to it later.

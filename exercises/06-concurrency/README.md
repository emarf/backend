# Module 6. Transactions and concurrency

On your laptop one request runs at a time, so every check-then-write looks correct. In
production two requests for the same row arrive within a millisecond, and the code that read a
value is already wrong when it writes. This module is six of those bugs. Each function works
when it is called once and breaks when it is called several times at once. You fix each one
with a different tool, and you learn which tool fits which problem.

## How to work

```bash
pnpm db:lab               # once: add the module 6 lab tables to your working database
pnpm test:concurrency     # all module 6 checks (~5 s)
pnpm test:concurrency 03  # one task (api/test/concurrency/03-*.concurrency-spec.ts)
```

The lab tables live in [`db/lab/lab.sql`](../../db/lab/lab.sql), in their own schema `lab`
(`lab.wallets`, `lab.event_pages`, `lab.payments`, `lab.venue_staff`). They are not part of
the app, so they stay outside Prisma: `prisma migrate` only looks at the `public` schema and
never sees them. Money is in integer cents (`balance_cents`), the usual way to avoid rounding.

The tasks are plain functions that get a `pg` `Pool`. Each has a last parameter `pause`: the
tests use it to stop every concurrent caller at the same point, so a race happens on every run
and not once in a hundred. Keep the parameter. If your fix has no gap between a read and a
write, it has nowhere to call it, and that is fine.

**The real lesson is in two psql windows.** Open `pnpm db:psql` twice, side by side, and play
both requests by hand: `BEGIN` in both, run the statements in turn, and watch the second
window hang on a lock until the first one commits. Every task below has a short script for
this. The test only checks the result; the two windows show you why.

## Concurrency in six ideas

**A transaction lives on one connection.** `BEGIN`, the queries and `COMMIT` must go through
the same connection. `pool.query()` takes _any_ free connection for each call, so
`pool.query('BEGIN')` followed by `pool.query('UPDATE ...')` runs the UPDATE outside your
transaction. For a transaction take one client and keep it to the end:

```ts
const client = await pool.connect();
try {
  await client.query('BEGIN');
  // ... every query on `client`
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release(); // otherwise the pool runs out of connections
}
```

Prisma's `$transaction(async (tx) => ...)` does the same for you, and so does a single SQL
statement: one statement is always atomic on its own.

**ACID in one line each.** _Atomicity_: all of the transaction or nothing. _Consistency_:
constraints hold after every commit. _Isolation_: concurrent transactions do not see each
other's half-done work (how strictly, depends on the level). _Durability_: after `COMMIT`
returns, the data survives a crash. Isolation is the one that bites.

**Postgres runs in READ COMMITTED by default.** Each _statement_ sees the data committed
before that statement started. Two statements in one transaction can see different data,
because somebody committed in between. And a plain `SELECT` takes no locks at all: reading a
value does not stop anybody from changing it before you write.

**An UPDATE locks the rows it changes until the end of the transaction.** A second UPDATE of
the same row waits. When it continues, it re-reads the row and applies its own change to the
_new_ value. That is why `SET x = x + 1` is safe and `SET x = <value I read earlier>` is not.

**The anomalies you will meet:**

| Anomaly               | What happens                                                                    | Task |
| --------------------- | ------------------------------------------------------------------------------- | ---- |
| Lost update           | two read 100, both write 110, one +10 is gone                                   | 01   |
| Check-then-insert     | both check "seat is free", both insert                                          | 02   |
| Deadlock              | each holds a lock the other one needs; Postgres kills one                       | 03   |
| Stale write           | you save over a change you never saw                                            | 04   |
| Duplicate side effect | a retried request charges the card twice                                        | 05   |
| Write skew            | both read the same rule, each changes a _different_ row, together they break it | 06   |

**The tools, from the cheapest:**

| Tool                                                             | Use it when                                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| One atomic statement (`SET x = x + 1`, the check inside `WHERE`) | the read and the write fit in one statement                                |
| A constraint (`UNIQUE`, `CHECK`) + `ON CONFLICT`                 | the rule is about one row or one key                                       |
| `SELECT ... FOR UPDATE`                                          | you must read, think in code, then write; lock what you read               |
| A version column (optimistic locking)                            | a human edits for minutes; you cannot hold a lock that long                |
| An idempotency key                                               | the same request may arrive twice, and the effect is outside your database |
| `SERIALIZABLE` + retry                                           | the rule spans many rows and no single row to lock covers it               |

## Tasks

### 01 · Lost update

File: [`01-top-up.ts`](01-top-up.ts). It reads the balance, adds in JS and writes the result
back. Ten top-ups of 1.00 at once should add 10.00. They add less.

By hand, in two windows (`lab.wallets` row 1 starts at 10000):

```sql
-- A                                         -- B
BEGIN;                                       BEGIN;
SELECT balance_cents FROM lab.wallets
WHERE id = 1;  -- 10000
                                             SELECT balance_cents FROM lab.wallets
                                             WHERE id = 1;  -- 10000
UPDATE lab.wallets SET balance_cents = 10100
WHERE id = 1;
                                             UPDATE lab.wallets SET balance_cents = 10100
                                             WHERE id = 1;  -- hangs: A holds the row
COMMIT;
                                             -- B continues and writes 10100 again
                                             COMMIT;
```

Both added 1.00; the balance went up by 1.00. Now make the database do the arithmetic.

Learn: why the transaction in the by-hand script does not help, and what the second UPDATE
sees after the first one commits.

### 02 · Two people, one seat

File: [`02-buy-seat.ts`](02-buy-seat.ts). It checks that the seat is free and then inserts.
Ten buyers at once: several pass the check, the first insert wins, and the rest crash with
`duplicate key value violates unique constraint`. A user gets a 500 for a busy seat.

The table already has `UNIQUE (event_id, seat_no)`. That constraint, not your `SELECT`, is
what really stops a double sale. Let the insert itself decide, and turn "somebody was faster"
into `'taken'` instead of an error. Look up `INSERT ... ON CONFLICT`.

Learn: why a check in code is only a hint and the constraint is the guarantee, and how
`createOrder` in `orders.service.ts` solves a similar race differently (`FOR UPDATE` on the
event).

### 03 · Deadlock in a transfer

File: [`03-transfer.ts`](03-transfer.ts). The transfer is a proper transaction and locks both
wallets with `FOR UPDATE`. Still, A → B and B → A at the same time end with
`deadlock detected`, after a one-second wait.

By hand, wallets 1 and 2:

```sql
-- A: transfer 1 → 2                         -- B: transfer 2 → 1
BEGIN;                                       BEGIN;
SELECT * FROM lab.wallets
WHERE id = 1 FOR UPDATE;
                                             SELECT * FROM lab.wallets
                                             WHERE id = 2 FOR UPDATE;
SELECT * FROM lab.wallets
WHERE id = 2 FOR UPDATE;  -- waits for B
                                             SELECT * FROM lab.wallets
                                             WHERE id = 1 FOR UPDATE;  -- waits for A
-- after 1 s Postgres kills one of them: ERROR: deadlock detected
```

Each holds one lock and waits for the other. Fix it so that every transfer takes the locks in
the **same order**, whatever the direction.

Learn: why a consistent lock order makes a deadlock impossible, and why "catch the deadlock
error and retry" is a fallback, not a design.

### 04 · Optimistic locking

File: [`04-save-event-page.ts`](04-save-event-page.ts). Two admins open the same event page.
Each edits for five minutes and presses Save. Without a check, the second save silently
erases the first one. The page has a `version` column: the client sends the version it opened,
and the save must fail with `'conflict'` if the page is not at that version any more.

The starter checks the version and then updates, in two statements. One at a time that works;
two Saves at the same moment both pass the check. You have seen the fix in review 1 and
review 2: the check must be part of the write.

Learn: why you cannot use `FOR UPDATE` here (a lock held for five minutes while a human
types), and how this maps to HTTP: `ETag` + `If-Match`, and `409` or `412` on a conflict.

### 05 · Idempotent payment

File: [`05-charge-order.ts`](05-charge-order.ts). The client sends a payment with an
`Idempotency-Key`. The network drops the response, the client retries with the same key, and
the card must be charged **once**. The starter looks the key up first and charges if it is
not there. Five identical requests at once: five charges, then a crash on the primary key.

The rules are in the file. The idea: the first thing a request does is **claim** the key, with
an insert that only one request can win. Only the winner calls the provider. Everyone else
reads the claimed row and answers from it.

Two traps:

- Do not hold a transaction open while you wait for the provider. A transaction that waits
  on the network for seconds holds its locks and a connection for seconds. Claim, commit, then
  call.
- If the provider fails, the claim must not stay `processing` forever, or the client can never
  pay. Release it so a retry can start over.

Learn: how Stripe's `Idempotency-Key` header works, why the key comes from the client and not
from the server, and why a request with the same key but a different body is refused.

### 06 · Write skew

File: [`06-go-off-duty.ts`](06-go-off-duty.ts). At least one person must stay on duty at a
venue. The function counts who is on duty and lets the person go only if somebody else stays.
All of it is in one transaction. Two people at once: both count two, both leave, nobody is on
duty.

`FOR UPDATE` on your own row does not help: each transaction updates a _different_ row, so
their locks never meet. Nothing in READ COMMITTED connects "what I counted" with "what the
other one changed". Two ways out:

- **Lock something both must touch.** The venue row is the same for both. Lock it first, and
  the second check waits until the first one commits.
- **`SERIALIZABLE`.** Postgres tracks what each transaction read, and if two of them could not
  have run one after the other, it aborts one with error `40001`
  (`could not serialize access`). Your code catches exactly that code and runs the whole
  transaction again. A retry loop is part of the solution, not an extra.

Either is accepted. Try both by hand: in two windows, `BEGIN ISOLATION LEVEL SERIALIZABLE`,
count, update different rows, commit, and see which one fails.

Learn: why this is called write skew, why `SERIALIZABLE` is not the default (more aborts and
retries under load), and the textbook version of it: two doctors on call.

# Module 7. Redis

Postgres keeps the truth. Redis keeps things that are fast, small and allowed to disappear:
a copy of a hot row, a counter for the last minute, a seat that is yours for ten minutes, a
lock that says "somebody is already doing this". Every key can have a TTL, and Redis deletes it
on time by itself. This module is five functions, one for each of those jobs. Each starter
works when it is called once, and breaks under load, after a crash, or after time passes.

## How to work

```bash
pnpm db:up               # once: starts Redis next to Postgres (docker-compose.yml)
pnpm test:redis          # all module 7 checks (~5 s)
pnpm test:redis 03       # one task (api/test/redis/03-*.redis-spec.ts)
pnpm redis:cli           # a Redis console, like pnpm db:psql
```

The tests use Redis database 1 and empty it before every test. Your console opens database 0,
so nothing you try by hand gets in the way of the tests.

Every task gets a connected node-redis client (`redis` in the signature). Its methods are the
Redis commands in camelCase: `redis.get(key)`, `redis.incr(key)`, `redis.pTTL(key)`. Options go
in an object: `redis.set(key, value, { condition: 'NX', expiration: { type: 'EX', value: 60 } })`.

As in module 6, some tasks have a last parameter `pause`. The tests use it to stop every caller
at the same point. Keep it, even if your fix has no gap left to put it in.

**Try every task in `redis-cli` first.** Open two consoles side by side for the races. Redis
runs one command at a time, so a single command never races with another one. A race happens
only between two commands of yours.

## Redis in five ideas

**A key, a value, a TTL.** `SET k v EX 60` stores `v` for 60 seconds. `TTL k` shows how many
are left: `-1` means the key never expires, `-2` means it is gone. A key without a TTL lives
until somebody deletes it, so a missing `EXPIRE` is a memory leak with no error message.

**One command is atomic.** Redis runs commands one after another, on a single thread. `INCR`
reads, adds and writes in one step, and nobody can come in between. `GET` followed by `SET` is
two steps, and somebody else's `SET` can come in between. It is the same lost update as in
module 6, task 01, just in another database.

**`NX` means "only if it does not exist".** `SET k v NX` writes and answers `OK` only for the
first caller. Every other caller gets `nil`. This is the Redis version of
`INSERT ... ON CONFLICT DO NOTHING`, and it is the base of every hold and every lock.

**Several commands at once: `MULTI` or a script.** `MULTI` ... `EXEC` sends commands that run
together, with nothing in between (node-redis: `redis.multi().incr(k).expire(k, 60).exec()`).
You cannot read a value in the middle of `MULTI` and decide in code. If you need "read, check,
then write", use a Lua script (`EVAL`): Redis runs the whole script as one command.

**Redis may lose data.** It keeps everything in memory, and here it has no disk volume at all.
So keep only things you can rebuild or lose: a cache, a counter, a hold, a lock. The order and
the ticket go to Postgres.

| Job                  | Commands                | Task |
| -------------------- | ----------------------- | ---- |
| Cache a hot read     | `GET`, `SET ... EX`     | 01   |
| Drop a stale copy    | `DEL`                   | 02   |
| Count requests       | `INCR`, `EXPIRE`        | 03   |
| Hold for N minutes   | `SET ... NX EX`         | 04   |
| One worker at a time | `SET ... NX PX`, `EVAL` | 05   |

## Tasks

### 01 · Cache-aside

File: [`01-get-event.ts`](01-get-event.ts). The event page is the most read thing in the app,
and every view goes to Postgres. Put a cache in front of it: look in Redis first; on a miss,
read Postgres, store the result with a TTL, and return it.

By hand:

```
GET event:1                  -- (nil): a miss
SET event:1 "{\"id\":1}" EX 60
GET event:1                  -- a hit
TTL event:1                  -- 57, 56, ...
```

A hit must return exactly what a miss returns. Redis stores strings, so think about what
`JSON.stringify` does to every field of the object, and check that the starter's object
survives the round trip.

Learn: why this pattern is called cache-aside (the app, not the database, fills the cache);
what TTL to choose and what it costs you; what a cache stampede is (a hot key expires and a
thousand requests go to Postgres at once); and why an unknown id goes to Postgres every time.

### 02 · Invalidation

File: [`02-rename-event.ts`](02-rename-event.ts). After a rename, task 01 keeps serving the old
title until the TTL runs out. The starter deletes the cached copy, so it looks right. But it
deletes at the wrong moment.

Play it with two windows, one `pnpm db:psql` and one `pnpm redis:cli`:

```
-- the rename                       -- a reader, at the same time
DEL event:2
                                    GET event:2              -- (nil): a miss
                                    -- reads Postgres: the OLD title
                                    SET event:2 "old" EX 60
UPDATE events SET title = 'New' ...
-- done. The cache says "old" for a whole minute.
```

Find an order of the two steps where a reader in the middle cannot leave the old title behind.

Learn: why you delete the key and do not write the new value into it (two renames at once
could leave the older one in the cache); why the TTL is still needed when you invalidate
(it is the safety net for every invalidation you forgot); and the famous line about the two
hard things in computer science.

### 03 · Rate limiting

File: [`03-allow-request.ts`](03-allow-request.ts). At most `limit` requests per client in
each window of `windowSeconds`; the rest get `429 Too Many Requests`. The starter reads the
counter, compares, and writes `count + 1`. It has two bugs: twenty requests at once all read
the same counter, and the counter never expires, so a client that hits the limit is blocked
forever.

By hand:

```
INCR rate:u1                 -- 1
INCR rate:u1                 -- 2
EXPIRE rate:u1 60 NX         -- set the TTL only if there is none yet
TTL rate:u1
```

`INCR` returns the new value, so the counter and the check are one step. Then make sure every
counter gets a TTL, even if the process crashes right after the `INCR`.

Learn: fixed window vs sliding window vs token bucket, and what a fixed window allows at the
edge of two windows (up to 2 × `limit` in a second); why you rate-limit by user or API key,
and by IP only for anonymous requests; and the headers `429`, `Retry-After`,
`RateLimit-Remaining`.

### 04 · Holding a seat

File: [`04-hold-seat.ts`](04-hold-seat.ts). A buyer picks a seat and has ten minutes to pay.
For those ten minutes nobody else can pick it; if the buyer leaves, the seat is free again by
itself. The starter checks, then writes, with no TTL: two buyers can both get the seat, and a
buyer who leaves keeps it forever.

By hand, in two consoles:

```
-- A                                -- B
SET hold:1:7 42 NX EX 600     -- OK
                                    SET hold:1:7 43 NX EX 600     -- (nil): taken
                                    GET hold:1:7                  -- "42"
TTL hold:1:7                  -- 597
```

One command decides who gets the seat. Then think about what the second call of the same
buyer should see.

Learn: why the hold lives in Redis and the sold ticket in Postgres (`UNIQUE` still guards the
sale, as in module 6, task 02); what the payment step must check before it creates the ticket;
and how this compares to a row with `held_until` in Postgres.

### 05 · Distributed lock

File: [`05-with-lock.ts`](05-with-lock.ts). The app runs on three servers, and a nightly job
must run on only one of them. A lock in Postgres would work too; a lock in Redis is the common
choice when the job does not touch Postgres. The starter has three bugs:

1. It checks and then writes, so two servers can both get the lock.
2. The lock has no TTL, so a server that crashes inside `fn` holds it forever.
3. It deletes the lock at the end without looking whose it is.

Bug 3 shows up only together with the fix for bug 2. Server A takes the lock for 30 s, and the
job runs for 40 s. At 30 s the lock expires and server B takes it. At 40 s server A finishes
and deletes... B's lock. Now a third server can start too.

The fix: each caller puts a random token into the lock, and releases it only if the token is
still its own. "Read, compare, delete" is three steps, so it must be one Lua script:

```
SET lock:report my-token NX PX 30000
EVAL "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0" 1 lock:report my-token
```

In node-redis: `redis.eval(script, { keys: [key], arguments: [token] })`. Redis 8.4+ can do the
same in one built-in command (`DELEX key IFEQ token`), but the script works everywhere,
including managed Redis services and older versions.

Learn: why a TTL turns "the lock is mine" into "the lock is probably still mine", and what a
fencing token is; what Redlock is and why many people prefer Postgres advisory locks
(`pg_advisory_lock`) when the data is in Postgres anyway; and why a lock is a coordination
tool, not a replacement for constraints and transactions.

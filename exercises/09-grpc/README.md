# Module 9. Microservices and gRPC

Payments move out of the ticket app into a service of their own, with their own team, their
own database and their own deploys. The ticket app used to call `charge()`, a function in the
same process. Now it calls the payment service over the network, and that call can do
three things a function call never did. It can hang. It can fail and say nothing useful. It
can do the work and lose the answer, so the caller cannot tell whether the order was charged.
And the two sides now deploy separately, so the contract between them must survive a release
of one side without the other.

This module is five places where that goes wrong, and the fix for each one.

## How to work

```bash
pnpm test:grpc            # all module 9 checks (~2 s when they pass)
pnpm test:grpc 03         # one task (api/test/grpc/03-*.grpc-spec.ts)
```

No Docker this time. Every test starts the payment service on a free port in the same
process and connects a real gRPC client to it, so every call goes over the network.

The library is [`@grpc/grpc-js`](https://github.com/grpc/grpc-node), the official one. NestJS
uses it too, under `@nestjs/microservices`. [`payment.proto`](payment.proto) is the contract.
[`grpc.ts`](grpc.ts) loads it and holds the shared code: the message types, a client factory
and a server starter.

## gRPC in five ideas

**The contract comes first.** You describe the service in a `.proto` file: its methods and
the messages they take and return. Both sides generate their code from that file. This is the
same idea as a GraphQL schema with codegen on the frontend: a typed client nobody writes by
hand, and a compile error instead of a 400 in production.

**Protobuf sends numbers, not names.** On the wire, `order_id = 2` is "field 2, a varint".
The name `order_id` exists only in the `.proto` file. The message is binary, small and fast to
parse, and both sides must agree on what each number means. Task 04 is about exactly this.

**It runs over HTTP/2.** There is one long-lived connection, many calls on it at once, and
streaming in both directions. It is fast between services. Browsers cannot speak raw gRPC, so
the frontend still gets REST or GraphQL from a gateway, and the gateway talks gRPC to the
services behind it.

**Errors are status codes, not HTTP codes.** Every failed call has one of 16 codes and a
`details` string. The caller decides what to do from the code alone:

| gRPC code             | Means                                   | ≈ HTTP | Retry?  |
| --------------------- | --------------------------------------- | ------ | ------- |
| `INVALID_ARGUMENT`    | the request is wrong                    | 400    | no      |
| `NOT_FOUND`           | no such thing                           | 404    | no      |
| `FAILED_PRECONDITION` | not allowed in the current state        | 409    | no      |
| `UNAVAILABLE`         | the service is down or overloaded       | 503    | yes     |
| `DEADLINE_EXCEEDED`   | no answer in time; the work may be done | 504    | careful |
| `UNKNOWN`, `INTERNAL` | something broke, nobody knows what      | 500    | ?       |

**A network call is not a function call.** It can be slow, it can fail half way, and the
service on the other side can be down for a minute. Every call between services needs a
deadline (task 02), a retry policy that cannot charge twice (task 03), and a way to stop
hammering a service that is already down (task 05).

| Problem                                     | Fix                                           | Task |
| ------------------------------------------- | --------------------------------------------- | ---- |
| Every error reaches the caller as `UNKNOWN` | the status code that fits                     | 01   |
| A hung service hangs the caller             | a deadline on every call                      | 02   |
| A retry charges the order twice             | one idempotency key, retry only what can pass | 03   |
| A new `.proto` breaks the old clients       | never change or reuse a field number          | 04   |
| A dead service is hit on every request      | a circuit breaker                             | 05   |

## Tasks

### 01 · Status codes

File: [`01-payment-server.ts`](01-payment-server.ts), the server side. The handler refuses bad
requests with `callback(new Error('...'))`. The caller gets `UNKNOWN` for all of them: it
cannot tell "this order does not exist" from "the service is broken", so it cannot decide
whether to retry or to show the user an error. Answer each refusal with the code that fits,
and check one more thing the handler forgot.

A gRPC error is an object with a `code` (`grpc.status.NOT_FOUND`, ...) and `details`, the text
the caller sees.

Learn: why `UNKNOWN` is the worst answer a service can give; how a gateway maps gRPC codes to
HTTP for the frontend; and why `details` must never carry a stack trace or a SQL error.

### 02 · Deadlines

File: [`02-charge.ts`](02-charge.ts), the client side. By default a gRPC call in Node has **no
deadline at all**: if the payment service hangs, the call waits forever. Every request of the
ticket app that pays for an order waits with it, until the app runs out of memory or
connections. Give every call a deadline. Look at the second argument of `client.charge`.

Learn: why gRPC talks about a deadline (a point in time) and not a timeout (a duration): the
server reads it with `call.getDeadline()` and passes it on to its own calls, so the whole
chain gives up at once; and what the server does with the work after the client gives up (it
goes on, unless it watches `call.cancelled`).

### 03 · Retries

File: [`03-charge-with-retry.ts`](03-charge-with-retry.ts). It uses your `charge` from task 02,
so finish that one first. The starter has three bugs:

1. It retries every error. `INVALID_ARGUMENT` will be just as invalid the second time.
2. It makes a new idempotency key for every attempt. Think of `DEADLINE_EXCEEDED`: the payment
   service charged the card, and the answer came too late. What does the retry with a new key
   do? You built the other half of this in module 6, task 05.
3. It retries at once. A service that is down for a second gets the second and the third call
   in the same millisecond. Wait before each retry, and wait longer each time: 100 ms, 200 ms,
   400 ms. That is exponential backoff.

Learn: why `DEADLINE_EXCEEDED` is the dangerous code (you do not know if the work was done);
what a retry storm is, and why production backoff adds jitter, the same jitter you used for
TTLs in module 7; and that gRPC can retry by itself (a `retryPolicy` in the service config),
which you only switch on for methods that are safe to repeat.

### 04 · Evolving the contract

File: [`04-payment-v2.proto`](04-payment-v2.proto). Version 2 adds a currency and removes the
unused `note`. Somebody "tidied up" the field numbers while doing it. For a rolling deploy,
old and new servers run side by side for a while, so v1 clients talk to v2 servers and the
other way round. The tests do exactly that, and the amount arrives as `0`, or not at all.

Compare the field numbers in v1 and v2, and remember the second idea above: on the wire there
are only numbers. Then make sure nobody can ever give the number of `note` to a new field. A
client that is a year old still sends it. Look up `reserved` in proto3.

Learn: which changes are safe (add a field with a new number, rename a field) and which break
clients (change a number or a type, reuse a number); why the package is still `payments.v1`
(the package is part of the URL of every call, `/payments.v1.PaymentService/Charge`, and a
real breaking change becomes `payments.v2` running next to v1); and `buf breaking`, a CI check
that catches all of this before a merge.

### 05 · Circuit breaker

File: [`05-circuit-breaker.ts`](05-circuit-breaker.ts). The payment service is down for five
minutes. Every request still calls it, waits for the deadline and fails. The users wait, the
ticket app holds a connection for each of them, and the payment service, trying to come back
up, gets the full load at once. A breaker stops calling a service that keeps failing:

```
           3 failures in a row
  CLOSED ──────────────────────▶ OPEN ── every call fails at once, fn is not called
    ▲                             │
    │ trial succeeds              │ cooldown is over
    │                             ▼
    └──────────────────────── HALF-OPEN ── one trial call goes through
                                  │
                                  └── trial fails ──▶ OPEN again, a new cooldown
```

The starter is empty: `run(fn)` just calls `fn`. Write the three states. The tests control the
clock through `now`, so do not call `Date.now()` yourself. Only `SERVICE_FAILURES` count: a
caller's bad request says nothing about the health of the service.

Learn: what to show the user while the circuit is open (a fallback: "payment is delayed, we
will email you", and the order goes to the outbox from module 8); and why in production you
take a library (`opossum`), or let a service mesh (Envoy, Istio) do the deadlines, retries and
breaking outside your code.

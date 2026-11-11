# Review 2. Module 4 again, from a different angle

Five short tasks, 15–20 minutes each. Each one repeats something from module 4, but on a
different problem, so you cannot copy your old code: you have to remember the idea.
There are no reference solutions for this review. If you get stuck, ask.

```bash
pnpm test:review2      # all five
pnpm test:review2 03   # one task (api/test/review-2/03-*.review-spec.ts)
pnpm test:auth         # module 4 must stay green
```

Tasks 01 and 02 are endpoints in your API. Tasks 03–05 are plain functions in this folder.

## 01 · Change the password: `POST /auth/password`

Repeats: `scrypt` verify, DTO validation, deleting sessions, clearing a cookie.

```json
{ "currentPassword": "correct horse", "newPassword": "battery staple" }
```

- Only for a logged-in user (no session → **401**).
- Wrong `currentPassword` → **403**, and nothing changes. `newPassword` must follow the same
  rules as at registration, otherwise **400**.
- Success → **204**. The new password works, the old one does not.
- Logs out **everywhere**: every session and every refresh token of the user stops working,
  the current one included, and the response clears the `sid` cookie.

Answer for yourself: why 403 and not 401 for a wrong current password, when login answers
401? (Think about what the frontend does when it gets a 401.) And why must a password change
kill the other sessions?

## 02 · Cancel my order: `POST /me/orders/:id/cancel`

Repeats: IDOR, the check inside the UPDATE (review 1, task 04), 404 vs 409.

- My `pending` order → **204**, and it is `cancelled`.
- Someone else's order, or one that does not exist → **404**, and nothing changes.
- My order that is not `pending` → **409**.
- Two cancels at the same time → exactly one **204**, the other **409**.

Answer for yourself: what is the smallest number of queries that tells all three cases apart,
and which of them must be one atomic statement?

## 03 · Is this webhook really from the payment provider?

File: `03-webhook-signature.ts`. Repeats: HMAC, `timingSafeEqual`, signing the right bytes.

A payment provider calls your API when a payment succeeds. Anyone on the internet can call the
same URL, so the provider signs every call. The header looks like:

```
Payment-Signature: t=1762700000,v1=5f2b9c...e1
```

- `t` is a Unix timestamp in seconds. `v1` is HMAC-SHA256, in hex, of the string
  `` `${t}.${rawBody}` ``, with the secret you share with the provider.
- Return `true` only when the signature matches **and** `t` is at most 5 minutes old.
- Any broken header (missing parts, wrong length, not hex) → `false`, never an exception.

Answer for yourself: why is `t` inside the signed string and not just next to it? What
attack does the 5-minute window stop? And why must you sign the *raw* body, not
`JSON.stringify(req.body)`?

## 04 · Sorting without SQL injection

File: `04-sorted-search.ts`. Repeats: query parameters, and where they stop working.

Search events by title, like `GET /search` from task 08, plus a `sort` from the query string:
`title`, `-title`, `starts_at` or `-starts_at` (`-` means descending), ties by `id`.

- `q` goes in as a parameter, as before.
- But `ORDER BY $2` does not do what you want: a parameter is always a *value*, and a column
  name is not a value. So the sort has to be glued into the SQL text, and the only safe way to
  glue is from a list that *you* wrote.
- Anything that is not one of the four values → throw, before the query is sent.

Answer for yourself: what does `ORDER BY $2` with `'title'` actually sort by? And why is
"remove dangerous characters from `sort`" worse than an allowlist?

## 05 · Find the bugs

File: `05-find-the-bugs.ts`. Repeats: all of module 4, from the reviewer's chair.

A colleague wrote password hashing, a JWT and a cookie in a hurry. It compiles and works on
the happy path. Fix the bugs, but do not rewrite the file from scratch: change only the lines
that are wrong, like in a real code review.

The tests find seven bugs (some show up only after you fix another one). There is an eighth
that no test here can catch: find it by reading.
Most of these bugs you have already met in module 4.

When it passes, say each bug out loud in one sentence, the way you would write a review
comment: what is wrong, what can an attacker or a user do because of it, and the fix.

-- Bulk data for module 5: enough rows that a missing index really hurts.
-- Deterministic like 02-seed.sql (formulas, no random()), so query plans are the same everywhere.
-- Runs after the migrations, so every row must satisfy your constraints.
--   pnpm db:bulk   — adds it to the working database (run it once, after pnpm db:migrate)
--   pnpm test:perf — the module 5 tests add it to the test database themselves

-- Where the new rows start, so the formulas below can point at them
CREATE TEMP TABLE bulk_start AS
SELECT
    (SELECT coalesce(max(id), 0) FROM users)  AS user_id,
    (SELECT coalesce(max(id), 0) FROM events) AS event_id,
    (SELECT coalesce(max(id), 0) FROM orders) AS order_id;

-- 100k users
INSERT INTO users (email, name, city, created_at)
SELECT
    'bulk' || i || '@mail.test',
    'Bulk User ' || i,
    (ARRAY['London','Berlin','Paris','Warsaw','Prague','Lisbon'])[(i * 5 % 6) + 1],
    timestamptz '2024-01-01 00:00:00+00' + make_interval(mins => i * 9973 % (60 * 24 * 900))
FROM generate_series(1, 100000) AS i;

-- 50k events over three years, 5 categories
INSERT INTO events (venue_id, title, category, starts_at, base_price)
SELECT
    (i * 7 % 8) + 1,
    'Bulk Event ' || i,
    (ARRAY['concert','theatre','standup','sport','festival'])[(i * 3 % 5) + 1],
    timestamptz '2024-01-01 18:00:00+00' + make_interval(hours => i * 7919 % (24 * 365 * 3)),
    10 + (i * 37 % 140)
FROM generate_series(1, 50000) AS i;

-- 1M orders over 900 days: 70% paid, 15% cancelled, 10% refunded, 5% pending
INSERT INTO orders (user_id, status, created_at, paid_at)
SELECT
    b.user_id + 1 + (i::bigint * 7919 % 100000)::int,
    s.status,
    s.created_at,
    CASE WHEN s.status IN ('paid', 'refunded') THEN s.created_at + interval '5 minutes' END
FROM generate_series(1, 1000000) AS i
CROSS JOIN bulk_start AS b
CROSS JOIN LATERAL (
    SELECT
        CASE WHEN i % 20 < 14 THEN 'paid'
             WHEN i % 20 < 17 THEN 'cancelled'
             WHEN i % 20 < 19 THEN 'refunded'
             ELSE 'pending' END AS status,
        timestamptz '2024-01-01 00:00:00+00'
            + make_interval(secs => (i::bigint * 104729 % (86400 * 900))::int) AS created_at
) AS s;

-- 1M tickets, two per order for the first 500k orders; each event gets seats 1..20
INSERT INTO tickets (order_id, event_id, seat_no, price)
SELECT
    b.order_id + 1 + j / 2,
    b.event_id + 1 + j % 50000,
    j / 50000 + 1,
    10 + ((j % 50000 + 1) * 37 % 140)
FROM generate_series(0, 999999) AS j
CROSS JOIN bulk_start AS b;

DROP TABLE bulk_start;

-- Fresh statistics, so the planner knows how big the tables are now
ANALYZE;

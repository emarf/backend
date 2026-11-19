SET client_min_messages = warning;

-- Module 6 lab tables. They live in their own schema `lab`, outside `public`,
-- so Prisma does not see them and `prisma migrate dev` never asks to drop them.
-- Safe to run again: it only creates what is missing.
-- Money is stored in integer cents: no rounding, and pg returns a JS number, not a string.

CREATE SCHEMA IF NOT EXISTS lab;

-- 01 and 03: a balance per user
CREATE TABLE IF NOT EXISTS lab.wallets (
    id             serial  PRIMARY KEY,
    user_id        integer NOT NULL REFERENCES public.users (id),
    balance_cents  integer NOT NULL CHECK (balance_cents >= 0)
);

-- 04: an event page that two admins can edit at the same time
CREATE TABLE IF NOT EXISTS lab.event_pages (
    event_id     integer PRIMARY KEY REFERENCES public.events (id),
    description  text    NOT NULL,
    version      integer NOT NULL DEFAULT 1
);

-- 05: one row per payment attempt, keyed by the client's idempotency key
CREATE TABLE IF NOT EXISTS lab.payments (
    idempotency_key     text        PRIMARY KEY,
    order_id            integer     NOT NULL REFERENCES public.orders (id),
    amount_cents        integer     NOT NULL CHECK (amount_cents > 0),
    status              text        NOT NULL CHECK (status IN ('processing', 'succeeded')),
    provider_charge_id  text,
    created_at          timestamptz NOT NULL DEFAULT now()
);

-- 06: who works at a venue tonight; at least one person must stay on duty
CREATE TABLE IF NOT EXISTS lab.venue_staff (
    id        serial  PRIMARY KEY,
    venue_id  integer NOT NULL REFERENCES public.venues (id),
    name      text    NOT NULL,
    on_duty   boolean NOT NULL
);

-- A few rows to play with in psql (the tests make their own)
INSERT INTO lab.wallets (user_id, balance_cents)
SELECT u, 10000 FROM generate_series(1, 2) AS u
WHERE NOT EXISTS (SELECT 1 FROM lab.wallets);

INSERT INTO lab.event_pages (event_id, description)
SELECT 1, 'Doors open at 18:00.'
WHERE NOT EXISTS (SELECT 1 FROM lab.event_pages);

INSERT INTO lab.venue_staff (venue_id, name, on_duty)
SELECT 1, name, true FROM unnest(ARRAY['Alice', 'Bob']) AS name
WHERE NOT EXISTS (SELECT 1 FROM lab.venue_staff);

SET client_min_messages = warning;

-- Lab tables for modules 6, 8 and 10. They live in their own schema `lab`, outside `public`,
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

-- Module 8, 02 and 03: the transactional outbox. A row is written in the same transaction as the
-- change it describes; a relay sends it to Kafka later and sets sent_at
CREATE TABLE IF NOT EXISTS lab.outbox (
    id          bigserial   PRIMARY KEY,
    topic       text        NOT NULL,
    key         text        NOT NULL,
    payload     jsonb       NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    sent_at     timestamptz
);

-- The relay only ever looks for unsent rows, in id order
CREATE INDEX IF NOT EXISTS outbox_unsent_idx ON lab.outbox (id) WHERE sent_at IS NULL;

-- Module 8, 04: the events a consumer has already handled, and what handling one means here
CREATE TABLE IF NOT EXISTS lab.processed_events (
    event_id      uuid        PRIMARY KEY,
    processed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lab.emails (
    id          serial      PRIMARY KEY,
    order_id    integer     NOT NULL REFERENCES public.orders (id),
    kind        text        NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- Module 10, 04: an order at the checkout, paid through a slow payment provider
CREATE TABLE IF NOT EXISTS lab.checkouts (
    id            serial  PRIMARY KEY,
    amount_cents  integer NOT NULL CHECK (amount_cents > 0),
    status        text    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
    charge_id     text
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

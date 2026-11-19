import { Pool } from 'pg';

// Enough connections for every concurrent caller in a test to hold its own
export const createPool = () =>
  new Pool({ connectionString: process.env.DATABASE_URL, max: 30 });

export const resetLab = (db: Pool) =>
  db.query(
    'TRUNCATE lab.wallets, lab.event_pages, lab.payments, lab.venue_staff RESTART IDENTITY',
  );

// A starting gate for a race. Every caller waits at `pause()` until all `parties` have arrived,
// then they all run on together, so a read-then-write gap is hit every time, not once in a while.
// A caller that is blocked on a lock never arrives; after `timeoutMs` the gate opens anyway,
// so a correct solution is only slowed down, never stuck. Once open, it stays open.
export function barrier(parties: number, timeoutMs = 300): () => Promise<void> {
  let arrived = 0;
  let timer: NodeJS.Timeout | undefined;
  let open!: () => void;
  const gate = new Promise<void>((resolve) => {
    open = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  return () => {
    arrived += 1;
    if (arrived >= parties) open();
    else timer ??= setTimeout(open, timeoutMs);
    return gate;
  };
}

// Runs every call at the same time and returns their results; a call that throws fails the test
// with its own error (a deadlock, a duplicate key...), which is what you need to see.
export const together = <T>(calls: (() => Promise<T>)[]) =>
  Promise.all(calls.map((call) => call()));

export const times = <T>(n: number, make: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => make(i));

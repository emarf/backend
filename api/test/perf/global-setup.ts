import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import baseSetup from '../global-setup';

const BULK_SQL = join(__dirname, '..', '..', '..', 'db', 'bulk', 'bulk.sql');

// Same test database as the other modules, plus a million orders on top,
// so a missing index shows up in the query plan
export default async function globalSetup(): Promise<void> {
  await baseSetup();
  const db = new Client({
    connectionString: 'postgres://app:app@localhost:5432/tickets_test',
  });
  await db.connect();
  try {
    await db.query(readFileSync(BULK_SQL, 'utf8'));
  } finally {
    await db.end();
  }
}

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import baseSetup from '../global-setup';

const LAB_SQL = join(__dirname, '..', '..', '..', 'db', 'lab', 'lab.sql');

// Same test database as the other modules, plus the module 6 lab tables
export default async function globalSetup(): Promise<void> {
  await baseSetup();
  const db = new Client({
    connectionString: 'postgres://app:app@localhost:5432/tickets_test',
  });
  await db.connect();
  try {
    await db.query(readFileSync(LAB_SQL, 'utf8'));
  } finally {
    await db.end();
  }
}

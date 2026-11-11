import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';

const TASK_DIR = join(
  __dirname,
  '..',
  '..',
  '..',
  'exercises',
  '05-performance',
);

// Reads the student's SQL and fails with a clear message while the file still has only comments
export function readTaskSql(file: string): string {
  const sql = readFileSync(join(TASK_DIR, file), 'utf8');
  if (!sql.replace(/--.*$/gm, '').trim()) {
    throw new Error(`Write your SQL in exercises/05-performance/${file}`);
  }
  return sql.trim().replace(/;$/, '');
}

export type PlanNode = {
  'Node Type': string;
  'Relation Name'?: string;
  'Index Name'?: string;
  'Actual Rows'?: number;
  'Actual Loops'?: number;
  Plans?: PlanNode[];
};

// EXPLAIN (ANALYZE) as JSON, flattened: every node of the plan tree in one list
export async function planNodes(
  db: Pool,
  sql: string,
  params: unknown[] = [],
  analyze = false,
): Promise<PlanNode[]> {
  const options = analyze ? 'ANALYZE, FORMAT JSON' : 'FORMAT JSON';
  const { rows } = await db.query(`EXPLAIN (${options}) ${sql}`, params);
  const nodes: PlanNode[] = [];
  const walk = (node: PlanNode) => {
    nodes.push(node);
    node.Plans?.forEach(walk);
  };
  walk(rows[0]['QUERY PLAN'][0].Plan);
  return nodes;
}

// A readable one-line plan for failure messages: "Limit > Sort > Seq Scan(events)"
export const describePlan = (nodes: PlanNode[]) =>
  nodes
    .map(
      (n) =>
        n['Node Type'] +
        (n['Relation Name'] ? `(${n['Relation Name']})` : '') +
        (n['Index Name'] ? `[${n['Index Name']}]` : ''),
    )
    .join(' > ');

export const seqScans = (nodes: PlanNode[], table: string) =>
  nodes.filter(
    (n) => n['Node Type'].includes('Seq Scan') && n['Relation Name'] === table,
  );

export const usedIndexes = (nodes: PlanNode[]) =>
  nodes.flatMap((n) => (n['Index Name'] ? [n['Index Name']] : []));

// The CREATE INDEX statement of an index, as Postgres stores it
export async function indexDef(db: Pool, name: string): Promise<string> {
  const { rows } = await db.query(
    'SELECT pg_get_indexdef($1::regclass) AS def',
    [name],
  );
  return rows[0].def;
}

// Fails with the whole plan in the message, so you see what Postgres did instead
export function expectNoSeqScan(nodes: PlanNode[], table: string): void {
  if (seqScans(nodes, table).length > 0) {
    throw new Error(
      `Postgres reads the whole ${table} table (Seq Scan).\nPlan: ${describePlan(nodes)}`,
    );
  }
}

export function expectNoSort(nodes: PlanNode[]): void {
  if (nodes.some((n) => n['Node Type'].includes('Sort'))) {
    throw new Error(
      `Postgres sorts the rows itself instead of reading them in index order.\nPlan: ${describePlan(nodes)}`,
    );
  }
}

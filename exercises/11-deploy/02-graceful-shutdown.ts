// Task 02. A small HTTP server, the shape of our API: requests use a Postgres pool. Kubernetes
// stops a pod with SIGTERM (on every deploy, scale-down or node drain), waits
// terminationGracePeriodSeconds (30 s by default), and then kills it with SIGKILL.
//
// Run it: node exercises/11-deploy/02-graceful-shutdown.ts, then curl localhost:3100/slow
import { createServer } from 'node:http';
import pg from 'pg';

const PORT = Number(process.env.PORT ?? 3100);
const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/tickets',
});

const server = createServer(async (req, res) => {
  if (req.url === '/slow') {
    // A request that takes a while: a report, a payment, an upload
    await pool.query('SELECT pg_sleep(0.5)');
    res.end('done');
    return;
  }
  res.end('ok');
});

server.listen(PORT, () => console.log(`listening on ${PORT}`));

process.on('SIGTERM', () => {
  console.log('SIGTERM received');

  server.close(async () => {
    await pool.end();
    process.exit(0);
  });

  setTimeout(() => {
    process.exit(1);
  }, 10000);
});

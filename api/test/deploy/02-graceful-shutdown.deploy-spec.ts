import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { EXERCISE_DIR, sleep } from './helpers';

const PORT = 3191;
const URL = `http://127.0.0.1:${PORT}`;

// Starts the task's server as its own process, like a container would
function startServer(): Promise<{
  child: ChildProcess;
  exited: Promise<number | null>;
}> {
  const child = spawn(
    process.execPath,
    [join(EXERCISE_DIR, '02-graceful-shutdown.ts')],
    {
      env: { ...process.env, PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  const exited = new Promise<number | null>((resolve) =>
    child.on('exit', resolve),
  );
  return new Promise((resolve, reject) => {
    child.stdout!.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('listening')) resolve({ child, exited });
    });
    child.on('exit', () =>
      reject(new Error('the server exited before it started')),
    );
  });
}

describe('02 · Graceful shutdown', () => {
  let child: ChildProcess | undefined;
  afterEach(() => child?.kill('SIGKILL'));

  it('finishes the request in flight, refuses new ones, and exits with 0', async () => {
    const server = await startServer();
    child = server.child;

    const inFlight = fetch(`${URL}/slow`).then((res) => res.text());
    await sleep(100); // the request is at the database now
    child.kill('SIGTERM');
    await sleep(100);

    const late = await fetch(`${URL}/`).then(
      () => 'answered',
      () => 'refused',
    );
    expect(late).toBe('refused');
    expect(await inFlight).toBe('done');
    expect(await server.exited).toBe(0);
  });

  it('exits at once when nothing is in flight', async () => {
    const server = await startServer();
    child = server.child;
    const started = Date.now();
    child.kill('SIGTERM');
    expect(await server.exited).toBe(0);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

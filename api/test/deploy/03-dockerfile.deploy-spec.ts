import { run, waitForOk } from './helpers';

const IMAGE = 'tickets-api:deploy-test';
const CONTAINER = 'tickets-api-deploy-test';
const PORT = 3192;
const MB = 1024 * 1024;

type ImageInfo = {
  Size: number;
  Config: { User?: string; Cmd: string[] | null; WorkingDir: string };
};

// Runs a shell command inside a throwaway container of the image
const inImage = (script: string) =>
  run('docker', ['run', '--rm', '--entrypoint', 'sh', IMAGE, '-c', script]);

describe('03 · The image', () => {
  let image: ImageInfo;

  beforeAll(async () => {
    await run('docker', [
      'build',
      '-q',
      '-f',
      'exercises/11-deploy/Dockerfile',
      '-t',
      IMAGE,
      '.',
    ]);
    [image] = JSON.parse(
      await run('docker', ['image', 'inspect', IMAGE]),
    ) as ImageInfo[];
  }, 600_000);

  afterAll(() => run('docker', ['rm', '-f', CONTAINER]).catch(() => {}));

  it('is small: slim base, production dependencies only (under 700 MB)', () => {
    expect(Math.round(image.Size / MB)).toBeLessThan(700);
  });

  it('runs as a user that is not root', () => {
    // No USER line means root, and docker inspect then leaves the field out
    expect(['root', '0']).not.toContain(image.Config.User || 'root');
  });

  it('starts node itself, in the exec form', () => {
    expect(image.Config.Cmd?.[0]).toBe('node');
  });

  it('carries no .env, no .git, no TypeScript sources and no compiler', async () => {
    const found = await inImage(
      `cd ${image.Config.WorkingDir || '/'}; ` +
        `find . -path ./node_modules -prune -o \\( -name .env -o -name .git -o -name '*.ts' ! -name '*.d.ts' \\) -print; ` +
        `ls node_modules/.pnpm 2>/dev/null | grep '^typescript@' || true`,
    );
    expect(found.split('\n').filter(Boolean)).toEqual([]);
  });

  it('serves the API, and stops at once on SIGTERM with exit code 0', async () => {
    await run('docker', [
      'run',
      '-d',
      '--name',
      CONTAINER,
      '-p',
      `${PORT}:3000`,
      '-e',
      'DATABASE_URL=postgres://app:app@host.docker.internal:5432/tickets_test',
      '-e',
      'JWT_SECRET=test-secret',
      IMAGE,
    ]);
    await waitForOk(`http://127.0.0.1:${PORT}/venues`, 30_000);

    const started = Date.now();
    await run('docker', ['stop', '-t', '8', CONTAINER]); // SIGTERM, then SIGKILL after 8 s
    const stoppedInMs = Date.now() - started;
    const exitCode = await run('docker', [
      'inspect',
      CONTAINER,
      '--format',
      '{{.State.ExitCode}}',
    ]);

    expect(stoppedInMs).toBeLessThan(3000);
    expect(exitCode).toBe('0'); // 137 means it was killed: it never heard the SIGTERM
  }, 60_000);
});

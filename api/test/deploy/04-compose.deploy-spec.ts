import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXERCISE_DIR, run } from './helpers';

const FILE = join(EXERCISE_DIR, 'compose.app.yml');

type ComposeService = {
  environment?: Record<string, string>;
  depends_on?: Record<string, { condition: string }>;
  healthcheck?: { test?: string[] };
};

describe('04 · The API in docker compose', () => {
  let api: ComposeService;

  beforeAll(async () => {
    // compose merges both files, fills in ${VARIABLES}, and prints the result as JSON
    const config = JSON.parse(
      await run('docker', [
        'compose',
        '-f',
        'docker-compose.yml',
        '-f',
        FILE,
        'config',
        '--format',
        'json',
      ]),
    ) as { services: Record<string, ComposeService> };
    api = config.services.api;
  });

  it('reaches Postgres by its service name, not localhost', () => {
    const url = new URL(api.environment!.DATABASE_URL);
    expect(url.hostname).toBe('postgres');
  });

  it('starts only when Postgres is healthy, not just started', () => {
    expect(api.depends_on?.postgres?.condition).toBe('service_healthy');
  });

  it('has a health check of its own, on /health', () => {
    expect(api.healthcheck?.test?.join(' ')).toContain('/health');
  });

  it('keeps JWT_SECRET out of the file: it comes from the environment', () => {
    const raw = readFileSync(FILE, 'utf8');
    expect(raw).toMatch(/JWT_SECRET:\s*\$\{JWT_SECRET/);
  });
});

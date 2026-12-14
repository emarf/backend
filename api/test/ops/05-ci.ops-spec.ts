import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

type Step = {
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
};
type Job = {
  needs?: string | string[];
  if?: string;
  services?: Record<
    string,
    {
      image: string;
      ports?: string[];
      options?: string;
      env?: Record<string, string>;
    }
  >;
  steps: Step[];
};
type Workflow = {
  on: Record<string, unknown>;
  jobs: { test: Job; deploy: Job };
};

const file = join(__dirname, '..', '..', '..', 'exercises', '12-ops', 'ci.yml');
const text = readFileSync(file, 'utf8');
// YAML 1.1 reads the key `on` as true; the yaml package keeps it as "on"
const workflow = parse(text) as Workflow;
const { test, deploy } = workflow.jobs;
const runs = (job: Job) => job.steps.map((s) => s.run ?? '').join('\n');

describe('05 · CI with GitHub Actions', () => {
  it('runs on pull requests and on pushes to main', () => {
    expect(workflow.on).toHaveProperty('pull_request');
    const push = workflow.on.push as { branches?: string[] } | undefined;
    expect(push?.branches).toEqual(['main']);
  });

  it('gives the tests a Postgres, and waits until it is healthy', () => {
    const postgres = Object.values(test.services ?? {}).find((s) =>
      s.image.startsWith('postgres'),
    );
    expect(postgres).toBeDefined();
    expect(postgres!.ports?.map(String)).toContain('5432:5432');
    expect(postgres!.env).toMatchObject({
      POSTGRES_USER: 'app',
      POSTGRES_PASSWORD: 'app',
    });
    expect(postgres!.options).toMatch(/--health-cmd/);
  });

  it('installs exactly the lockfile, with a dependency cache', () => {
    expect(runs(test)).toMatch(/pnpm install --frozen-lockfile/);
    expect(
      test.steps.some((s) => s.uses?.startsWith('pnpm/action-setup')),
    ).toBe(true);
    const node = test.steps.find((s) =>
      s.uses?.startsWith('actions/setup-node'),
    );
    expect(node?.with?.cache).toBe('pnpm');
  });

  it('runs the API tests', () => {
    expect(runs(test)).toMatch(/pnpm test:api/);
  });

  it('deploys only after the tests pass, and only from main', () => {
    expect([deploy.needs].flat()).toContain('test');
    expect(deploy.if).toMatch(/github\.ref == 'refs\/heads\/main'/);
    expect(deploy.if).toMatch(/github\.event_name == 'push'/);
  });

  it('takes the deploy token from the repository secrets, never from the file', () => {
    expect(text).not.toMatch(/ghp_/);
    const env = Object.assign(
      {},
      ...deploy.steps.map((s) => s.env ?? {}),
    ) as Record<string, string>;
    expect(env.DEPLOY_TOKEN).toMatch(/^\$\{\{\s*secrets\.DEPLOY_TOKEN\s*\}\}$/);
  });
});

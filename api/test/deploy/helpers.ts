import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const ROOT_DIR = join(__dirname, '..', '..', '..');
export const EXERCISE_DIR = join(ROOT_DIR, 'exercises', '11-deploy');

const execFileAsync = promisify(execFile);

// Runs a command from the repo root and returns its stdout
export async function run(command: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(command, args, {
    cwd: ROOT_DIR,
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout.trim();
}

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// Polls `url` until it answers 200, or fails after `timeoutMs`
export async function waitForOk(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await sleep(300);
  }
  throw new Error(`${url} did not answer 200 within ${timeoutMs} ms`);
}

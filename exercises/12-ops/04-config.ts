export type Config = {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  corsOrigins: string[];
};

type Env = Record<string, string | undefined>;

// Task 04. The app reads its settings from the environment (module 11). This version always
// starts: when a variable is missing it quietly takes a default. On your Mac that is handy. In
// production it means an API that signs tokens with 'dev-secret', or tries a database on
// localhost and fails on the first request instead of at the start.
export function loadConfig(env: Env = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const problems: string[] = [];

  let databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    if (production) {
      problems.push('DATABASE_URL is not set');
    }

    databaseUrl = 'postgres://app:app@localhost:5432/tickets';
  }

  // PORT is optional everywhere, but when it is set it must be a real port
  const port = Number(env.PORT?.trim() || '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be a whole number from 1 to 65535');
  }

  let jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    if (production) {
      problems.push('JWT_SECRET is not set');
    }

    jwtSecret = 'dev-secret';
  } else if (production && jwtSecret.length < 32) {
    // never put the value into the message: errors end up in logs
    problems.push('JWT_SECRET must be at least 32 characters');
  }

  let corsList = env.CORS_ORIGINS?.trim();
  if (!corsList) {
    if (production) {
      problems.push('CORS_ORIGINS is not set');
    }

    corsList = 'http://localhost:5173';
  }
  const corsOrigins = corsList
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (problems.length > 0) {
    throw new Error(`Invalid configuration:\n- ${problems.join('\n- ')}`);
  }

  return { port, databaseUrl, jwtSecret, corsOrigins };
}

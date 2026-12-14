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
  return {
    port: Number(env.PORT ?? 3000),
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/tickets',
    jwtSecret: env.JWT_SECRET ?? 'dev-secret',
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173').split(','),
  };
}

import { loadConfig } from '../../../exercises/12-ops/04-config';

const SECRET = 'a-long-random-secret-of-40-characters-xx';
const production = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://app:pw@db.internal:5432/tickets',
  JWT_SECRET: SECRET,
  CORS_ORIGINS: 'https://tickets.example.com',
};

describe('04 · Configuration', () => {
  it('reads a full production environment', () => {
    expect(
      loadConfig({
        ...production,
        PORT: '8080',
        CORS_ORIGINS: ' https://a.com , https://b.com ,',
      }),
    ).toEqual({
      port: 8080,
      databaseUrl: production.DATABASE_URL,
      jwtSecret: SECRET,
      corsOrigins: ['https://a.com', 'https://b.com'],
    });
  });

  it('has defaults for development', () => {
    const config = loadConfig({});
    expect(config.port).toBe(3000);
    expect(config.databaseUrl).toContain('localhost');
    expect(config.corsOrigins).toEqual(['http://localhost:5173']);
  });

  it('refuses to start in production without its settings, and names all of them at once', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL[\s\S]*JWT_SECRET[\s\S]*CORS_ORIGINS/,
    );
  });

  it('treats an empty value as missing (what ${JWT_SECRET} gives when .env has no such line)', () => {
    expect(() => loadConfig({ ...production, JWT_SECRET: '' })).toThrow(
      /JWT_SECRET/,
    );
    expect(() => loadConfig({ ...production, JWT_SECRET: '   ' })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('refuses a short JWT secret in production, without printing it', () => {
    let message = '';
    try {
      loadConfig({ ...production, JWT_SECRET: 'change-me' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/JWT_SECRET/);
    expect(message).not.toContain('change-me');
  });

  it('refuses a port that is not a port', () => {
    for (const PORT of ['abc', '3000.5', '0', '70000']) {
      expect(() => loadConfig({ PORT })).toThrow(/PORT/);
    }
  });
});

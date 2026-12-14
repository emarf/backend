import { formatLog } from '../../../exercises/12-ops/01-log';

const now = () => new Date('2026-12-11T10:00:00.000Z');
const parse = (line: string) => JSON.parse(line) as Record<string, unknown>;

describe('01 · Structured logs', () => {
  it('writes one JSON object per line, so a log system can search by field', () => {
    const line = formatLog('info', 'order paid', { orderId: 42 }, now);
    expect(parse(line)).toEqual({
      time: '2026-12-11T10:00:00.000Z',
      level: 'info',
      msg: 'order paid',
      orderId: 42,
    });
  });

  it('keeps one event on one line, even when the message has a line break', () => {
    const line = formatLog('warn', 'first line\nsecond line', {}, now);
    expect(line).not.toContain('\n');
    expect(parse(line).msg).toBe('first line\nsecond line');
  });

  it('logs an error with its message and stack, not as {}', () => {
    const error = new Error('connect ECONNREFUSED');
    const logged = parse(formatLog('error', 'query failed', { error }, now))
      .error as Record<string, string>;
    expect(logged.name).toBe('Error');
    expect(logged.message).toBe('connect ECONNREFUSED');
    expect(logged.stack).toContain('connect ECONNREFUSED');
  });

  it('never writes secrets, at any depth', () => {
    const line = formatLog(
      'info',
      'login',
      {
        user: { email: 'a@b.c', password: 'hunter2' },
        headers: { Authorization: 'Bearer abc.def', cookie: 'sid=s3cr3t' },
        attempts: [{ refreshToken: 'rt-123' }],
      },
      now,
    );
    expect(line).not.toMatch(/hunter2|abc\.def|s3cr3t|rt-123/);
    const entry = parse(line) as {
      user: Record<string, string>;
      headers: Record<string, string>;
    };
    expect(entry.user.email).toBe('a@b.c');
    expect(entry.user.password).toBe('[REDACTED]');
    expect(entry.headers.Authorization).toBe('[REDACTED]');
  });

  it('does not change the object it gets', () => {
    const fields = { user: { password: 'hunter2' } };
    formatLog('info', 'login', fields, now);
    expect(fields.user.password).toBe('hunter2');
  });
});

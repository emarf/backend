export type Level = 'debug' | 'info' | 'warn' | 'error';

// Task 01. One log line per event. In production nobody reads logs in a terminal: they go to a
// log system (Loki, Elasticsearch, CloudWatch, Datadog), and you search them: "every error for
// order 42 in the last hour". That works when a line is a JSON object with fields, and it breaks
// when a line is a sentence. Logs are also read by many people and kept for months, so a secret
// that gets into a log has leaked.
export function formatLog(
  level: Level,
  msg: string,
  fields: Record<string, unknown> = {},
  now: () => Date = () => new Date(),
): string {
  const log = {
    time: now().toISOString(),
    level,
    msg,
    ...(redact(fields) as Record<string, unknown>),
  };

  return JSON.stringify(log);
}

const SECRET_KEY = /password|token|secret|authorization|cookie/i;

function redact(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }

  if (Array.isArray(value)) {
    return value.map((val) => redact(val));
  }

  if (typeof value === 'object' && value != null) {
    const newFields: Record<string, unknown> = {};

    for (const [key, field] of Object.entries(value)) {
      newFields[key] = SECRET_KEY.test(key) ? '[REDACTED]' : redact(field);
    }

    return newFields;
  }

  return value;
}

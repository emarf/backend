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
  return `[${now().toISOString()}] ${level.toUpperCase()} ${msg} ${JSON.stringify(fields)}`;
}

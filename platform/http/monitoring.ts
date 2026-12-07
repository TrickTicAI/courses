import { createHash, timingSafeEqual } from 'node:crypto';
import { setSetting } from '../settings';
import { readHealth } from '../../modules/system';

export function metricsAuthorized(header?: string) {
  const token = process.env.COURSES_METRICS_TOKEN;
  if (!token || !header) return false;
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(header), hash('Bearer ' + token));
}
export async function metrics() {
  const h = await readHealth();
  const values = {
    courses_healthy: Number(!h.degraded),
    courses_jobs_queued: h.depth,
    courses_jobs_failed: h.failedCount,
    courses_storage_used_bytes: h.usedBytes,
    courses_backup_last_success_seconds: h.backupAt === null ? null : h.backupAt / 1000,
  };
  return (
    Object.entries(values)
      .flatMap(([name, value]) =>
        value === null ? [] : ['# TYPE ' + name + ' gauge', name + ' ' + value],
      )
      .join('\n') + '\n'
  );
}
export async function recordServerError(requestId: string) {
  await setSetting('system.httpError', Date.now()).catch(() => {});
  const dsn = URL.parse(process.env.COURSES_SENTRY_DSN ?? '');
  if (!dsn || dsn.protocol !== 'https:' || !dsn.username || !/\/\d+$/.test(dsn.pathname)) return;
  const eventId = requestId.replaceAll('-', '');
  const envelope = [
    { event_id: eventId },
    { type: 'event' },
    {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'node',
      level: 'error',
      message: 'Courses API returned a server error',
      tags: { requestId },
    },
  ]
    .map((part) => JSON.stringify(part))
    .join('\n');
  const endpoint = dsn.origin + dsn.pathname.replace(/\/(\d+)$/, '/api/$1/envelope/');
  await fetch(endpoint, {
    method: 'POST',
    body: envelope,
    redirect: 'error',
    signal: AbortSignal.timeout(2500),
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': 'Sentry sentry_version=7, sentry_key=' + dsn.username,
    },
  }).catch(() => {});
}

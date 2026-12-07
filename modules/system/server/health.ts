import { statfs } from 'node:fs/promises';
import { getPool } from '../../../platform/db';
import { schemaReady } from '../../../platform/db/migrations';
import { getSetting } from '../../../platform/settings';
import { runningVersion, compareVersions } from './releases';

type Status =
  | 'ok'
  | 'unconfigured'
  | 'unknown'
  | 'stopped'
  | 'failed'
  | 'full'
  | 'pending'
  | 'overdue'
  | 'waiting';
export type Health = Awaited<ReturnType<typeof readHealth>>;
export function backupStatus(
  state: { enabledAt: number; failedAt: number | null; lastSuccess: number | null } | null,
  now: number,
): Status {
  if (!state) return 'unconfigured';
  if (state.failedAt && state.failedAt >= (state.lastSuccess ?? 0)) return 'failed';
  if (now - (state.lastSuccess ?? state.enabledAt) > 36 * 3600_000) return 'overdue';
  return state.lastSuccess ? 'ok' : 'waiting';
}

export async function readHealth() {
  const statuses: Record<
    'database' | 'migrations' | 'worker' | 'mail' | 'storage' | 'backup',
    Status
  > = {
    database: 'failed',
    migrations: 'unknown',
    worker: 'unknown',
    mail: 'unknown',
    storage: 'unknown',
    backup: 'unknown',
  };
  let usedBytes: number | null = null,
    capacityBytes: number | null = null,
    /** What the school can still write (the filesystem keeps a reserve for its root user). */
    freeBytes: number | null = null;
  try {
    const fs = await statfs(process.env.COURSES_STORAGE_PATH || '.', { bigint: true });
    capacityBytes = Number(fs.blocks * fs.bsize);
    usedBytes = Number((fs.blocks - fs.bfree) * fs.bsize);
    freeBytes = Number(fs.bavail * fs.bsize);
    statuses.storage = fs.bavail * 100n <= fs.blocks * 10n ? 'full' : 'ok';
  } catch {
    /* The owner sees an unavailable reading. */
  }
  let depth: number | null = null,
    failedCount: number | null = null;
  let failedJobs: { id: string; name: string; at: Date }[] = [];
  let backupAt: number | null = null,
    backupFailedAt: number | null = null,
    httpError: number | null = null,
    mailError: number | null = null;
  let checkUpdates = true,
    update: string | null = null,
    releaseUnavailable = false;
  const version = runningVersion();
  try {
    await getPool().query('SELECT 1');
    statuses.database = 'ok';
    statuses.migrations = (await schemaReady()) ? 'ok' : 'pending';
    const [smtp, mail, backup, error, enabled, release] = await Promise.all([
      getSetting('email.smtp'),
      getSetting('system.mail'),
      getSetting('system.backup'),
      getSetting('system.httpError'),
      getSetting('system.checkUpdates'),
      getSetting('system.release'),
    ]);
    statuses.mail = !smtp ? 'unconfigured' : !mail ? 'waiting' : mail.ok ? 'ok' : 'failed';
    mailError = mail && !mail.ok ? mail.at : null;
    statuses.backup = backupStatus(backup, Date.now());
    backupAt = backup?.lastSuccess ?? null;
    backupFailedAt = backup?.failedAt ?? null;
    httpError = error;
    checkUpdates = enabled;
    update =
      enabled && release.latest && compareVersions(release.latest, version) > 0
        ? release.latest
        : null;
    releaseUnavailable = enabled && release.unavailable;
    const {
      rows: [jobs],
    } = await getPool().query(`
      SELECT EXISTS (SELECT 1 FROM pgboss.job WHERE name LIKE 'health-%' AND state='completed'
        AND completed_on > now() - interval '60 seconds') AS alive,
        count(*) FILTER (WHERE state IN ('created','active','retry'))::int AS depth,
        count(*) FILTER (WHERE state='failed')::int AS failed
      FROM pgboss.job WHERE name NOT LIKE 'health-%' AND name <> 'platform.dead'`);
    statuses.worker = jobs.alive ? 'ok' : 'stopped';
    depth = jobs.depth;
    failedCount = jobs.failed;
    failedJobs = (
      await getPool().query(`SELECT id, name, completed_on AS at FROM pgboss.job
      WHERE state='failed' AND name NOT LIKE 'health-%' AND name <> 'platform.dead'
      ORDER BY completed_on DESC LIMIT 20`)
    ).rows;
  } catch {
    /* Fresh databases and stopped dependencies retain their unknown readings. */
  }
  const degraded = Object.values(statuses).some(
    (s) => !['ok', 'unconfigured', 'waiting'].includes(s),
  );
  return {
    version,
    statuses,
    degraded,
    usedBytes,
    capacityBytes,
    freeBytes,
    depth,
    failedCount,
    failedJobs,
    backupAt,
    backupFailedAt,
    httpError,
    mailError,
    checkUpdates,
    update,
    releaseUnavailable,
  };
}

// Explicit list of anonymous facts. Never serialize settings, jobs, logs or environment variables.
export function supportBundle(h: Health) {
  return {
    version: h.version,
    statuses: h.statuses,
    queued: h.depth,
    failed: h.failedCount,
    usedBytes: h.usedBytes,
    capacityBytes: h.capacityBytes,
    backupAt: h.backupAt,
  };
}

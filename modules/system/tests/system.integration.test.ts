import { afterEach, expect, it, vi } from 'vitest';
import { getPool } from '../../../platform/db';
import { apiApp } from '../../../platform/http/app';
import { getBoss } from '../../../platform/jobs';
import { getSetting, setSetting } from '../../../platform/settings';
import { checkBackup } from '../jobs';
import { backupStatus, readHealth, supportBundle } from '../server/health';
import { checkRelease, compareVersions, releaseList } from '../server/releases';

afterEach(() => vi.unstubAllGlobals());

it('makes a single anonymous release request across concurrent workers, restarts and a failed check', async () => {
  const now = 2 * 86_400_000;
  const http = vi.fn(async () =>
    Response.json([
      { tag_name: 'v1.10.0' },
      { tag_name: 'v1.9.9' },
      { tag_name: 'v9.0.0', draft: true },
    ]),
  );
  vi.stubGlobal('fetch', http);
  // Boot a queue and exercise public, admin and auth reads and all scheduled inspection logic.
  await getBoss();
  for (const route of [
    '/api/health/ready',
    '/api/setup/status',
    '/api/auth/get-session',
    '/api/admin/system/support',
    '/api/metrics',
  ])
    await apiApp.request('http://localhost' + route);
  await checkBackup(now);
  await Promise.all([checkRelease(now), checkRelease(now), checkRelease(now + 1)]);
  expect(http.mock.calls).toHaveLength(1);
  expect(http).toHaveBeenCalledWith(releaseList, {
    redirect: 'error',
    credentials: 'omit',
    signal: expect.any(AbortSignal),
  });
  expect((await getSetting('system.release')).latest).toBe('1.10.0');
  await setSetting('system.checkUpdates', false);
  await checkRelease(now + 86_400_001);
  expect(http).toHaveBeenCalledTimes(1);
  await setSetting('system.checkUpdates', true);
  http.mockRejectedValueOnce(Error('offline'));
  await checkRelease(now + 86_400_002);
  await checkRelease(now + 86_400_003);
  expect(http).toHaveBeenCalledTimes(2);
  expect(await getSetting('system.release')).toMatchObject({ latest: '1.10.0', unavailable: true });
  expect(compareVersions('1.0.0-rc.10', '1.0.0-rc.2')).toBeGreaterThan(0);
  expect(compareVersions('1.0.0', '1.0.0-rc.2')).toBeGreaterThan(0);
});

it('reports a stopped worker, failing mail and an overdue backup without leaking mail or job payloads', async () => {
  await getBoss();
  await setSetting('email.smtp', {
    host: 'smtp.example.invalid',
    port: 465,
    tls: 'implicit',
    from: 'private@example.invalid',
  });
  await setSetting('system.mail', { at: Date.now(), ok: false });
  const old = Date.now() - 37 * 3600_000;
  await setSetting('system.backup', { enabledAt: old, lastSuccess: old, failedAt: null });
  const h = await readHealth();
  expect(h.statuses).toMatchObject({
    database: 'ok',
    migrations: 'ok',
    worker: 'stopped',
    mail: 'failed',
    backup: 'overdue',
  });
  expect(JSON.stringify(supportBundle(h))).not.toMatch(/smtp|example.invalid|failedJobs|password/i);
  expect(backupStatus({ enabledAt: old, lastSuccess: null, failedAt: old }, Date.now())).toBe(
    'failed',
  );
  const key = 'system_metrics_test_token';
  vi.stubEnv('COURSES_METRICS_TOKEN', key);
  try {
    expect((await apiApp.request('/api/metrics')).status).toBe(404);
    const response = await apiApp.request('/api/metrics', {
      headers: { authorization: 'Bearer ' + key },
    });
    expect(await response.text()).toContain('courses_healthy 0');
    await getPool().query(
      "UPDATE drizzle.__drizzle_migrations SET hash='test' WHERE name=(SELECT min(name) FROM drizzle.__drizzle_migrations)",
    );
    expect((await readHealth()).statuses.migrations).toBe('pending');
  } finally {
    vi.unstubAllEnvs();
  }
});

it('sends a localized backup warning to the owner once per day and retries a failed alert', async () => {
  const { db } = await import('../../../platform/db');
  const { user } = await import('../../../platform/db/schema');
  const email = await import('../../../platform/email');
  const now = Date.now();
  const owner = 'system-owner@example.invalid';
  await db()
    .insert(user)
    .values({ id: crypto.randomUUID(), name: 'Owner', email: owner, role: 'owner' });
  await setSetting('site.locale', 'he');
  await setSetting('email.smtp', {
    host: '127.0.0.1',
    port: 465,
    tls: 'implicit',
    from: 'sender@example.invalid',
  });
  await setSetting('system.backup', {
    enabledAt: now - 40 * 3600_000,
    lastSuccess: null,
    failedAt: null,
  });
  const send = vi
    .spyOn(email, 'sendRenderedEmail')
    .mockRejectedValueOnce(Error('mail offline'))
    .mockResolvedValue({ status: 'sent' });
  try {
    await expect(checkBackup(now)).rejects.toThrow('mail offline');
    await checkBackup(now + 1);
    await checkBackup(now + 2);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).toMatchObject({
      to: owner,
      html: expect.stringContaining('dir="rtl"'),
    });
  } finally {
    send.mockRestore();
  }
});

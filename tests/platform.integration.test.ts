import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, getPool } from '../platform/db';
import { user, session, settings, orders, courses } from '../platform/db/schema';
import { schemaReady } from '../platform/db/migrations';
import { getSetting, setSetting } from '../platform/settings';
import { sendEmail } from '../platform/email';
import { apiApp } from '../platform/http/app';
import { getBoss } from '../platform/jobs';
import { unseal } from '../platform/settings/crypto';
const origin = 'http://localhost';
function call(path: string, body?: unknown, extra: Record<string, string> = {}) {
  const headers = {
    'content-type': 'application/json',
    'x-courses-peer': '192.0.2.12',
    origin,
    ...extra,
  };
  return apiApp.request(origin + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}
it('matches the full migration history and fails closed when a record differs', async () => {
  expect(await schemaReady()).toBe(true);
  const {
    rows: [row],
  } = await getPool().query('SELECT id,hash FROM drizzle.__drizzle_migrations LIMIT 1');
  await getPool().query("UPDATE drizzle.__drizzle_migrations SET hash='modified' WHERE id=$1", [
    row.id,
  ]);
  try {
    expect((await call('health/live')).status).toBe(200);
    expect((await call('health/ready')).status).toBe(503);
    expect((await call('sample/status/en')).status).toBe(503);
  } finally {
    await getPool().query('UPDATE drizzle.__drizzle_migrations SET hash=$2 WHERE id=$1', [
      row.id,
      row.hash,
    ]);
  }
});
it('validates path parameters and publishes the sample route', async () => {
  expect((await call('sample/status/fr')).status).toBe(200);
  const result = await call('sample/status/not-a-locale');
  expect(result.status).toBe(400);
  expect(await result.json()).toEqual({
    error: { code: 'invalid_input', requestId: result.headers.get('x-request-id') },
  });
  expect(
    (await (await call('openapi.json')).json()).paths['/api/sample/status/{locale}'],
  ).toBeDefined();
});
it('updates Google at runtime and keeps its secret out of the settings row', async () => {
  const begin = () => call('auth/sign-in/social', { provider: 'google', disableRedirect: true });
  const clientSecret = randomUUID();
  expect((await begin()).ok).toBe(false);
  await setSetting('auth.google', { clientId: 'fixture.apps.googleusercontent.com', clientSecret });
  const [row] = await db().select().from(settings).where(eq(settings.key, 'auth.google'));
  expect(JSON.stringify(row)).not.toContain(clientSecret);
  const result = await begin();
  expect(result.status).toBe(200);
  expect(new URL((await result.json()).url).hostname).toBe('accounts.google.com');
  await setSetting('auth.google', null);
  expect((await begin()).ok).toBe(false);
  await setSetting('sample.enabled', false);
  expect(await getSetting('sample.enabled')).toBe(false);
});
it('stores sessions and applies one admin guard to learner, admin and owner', async () => {
  const email = randomUUID() + '@example.test',
    name = 'Test',
    password = randomUUID();
  expect((await call('auth/sign-up/email', { email, password, name, role: 'owner' })).status).toBe(
    400,
  );
  const signup = await call('auth/sign-up/email', { email, password, name });
  expect(signup.status).toBe(200);
  const cookie = signup.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  const [learner] = await db().select().from(user).where(eq(user.email, email));
  expect(learner.role).toBe('learner');
  expect(
    (await db().select().from(session).where(eq(session.userId, learner.id)))[0].ipAddress,
  ).toBe('192.0.2.12');
  expect((await call('admin/status')).status).toBe(401);
  expect((await call('admin/status', undefined, { cookie })).status).toBe(403);
  expect((await call('admin/sample/status', undefined, { cookie })).status).toBe(403);
  for (const role of ['admin', 'owner'] as const) {
    await db().update(user).set({ role }).where(eq(user.id, learner.id));
    expect((await call('admin/status', undefined, { cookie })).status).toBe(200);
  }
  const [course] = await db()
    .insert(courses)
    .values({ slug: randomUUID(), title: 'History' })
    .returning();
  await db()
    .insert(orders)
    .values({ userId: learner.id, courseId: course.id, email, amountMinor: 200, currency: 'USD' });
  await expect(db().delete(courses).where(eq(courses.id, course.id))).rejects.toThrow();
  await expect(db().delete(user).where(eq(user.id, learner.id))).rejects.toThrow();
  expect((await call('auth/sign-out', {}, { cookie })).status).toBe(200);
  expect((await call('admin/status', undefined, { cookie })).status).toBe(401);
});
it('uses database rate limits and ignores untrusted forwarding headers', async () => {
  const requests = () =>
    call(
      'auth/sign-in/email',
      { email: 'nobody@example.test', password: randomUUID() },
      {
        'x-forwarded-for': '192.0.2.' + Math.ceil(Math.random() * 200),
        'x-courses-peer': '198.51.100.9',
      },
    );
  let response = await requests();
  for (let n = 0; n < 12 && response.status !== 429; n++) response = await requests();
  expect(response.status).toBe(429);
  expect(
    (await getPool().query('SELECT count(*)::int AS count FROM rate_limits')).rows[0].count,
  ).toBeGreaterThan(0);
});
it('returns not configured and queues localized verification and password reset when SMTP is configured', async () => {
  const email = randomUUID() + '@example.test',
    password = randomUUID(),
    emailRequest = { email };
  expect(await sendEmail({ to: email, locale: 'en', template: 'reset', url: origin })).toEqual({
    status: 'not_configured',
  });
  expect((await call('auth/request-password-reset', emailRequest)).status).toBe(503);
  const boss = await getBoss();
  await boss.createQueue('platform.email');
  await setSetting('email.smtp', {
    host: 'localhost',
    port: 2525,
    tls: 'starttls',
    from: 'courses@example.test',
  });
  expect(
    (
      await call(
        'auth/sign-up/email',
        { email, password, name: 'Test' },
        { 'accept-language': 'he' },
      )
    ).status,
  ).toBe(200);
  expect((await call('auth/request-password-reset', emailRequest)).status).toBe(200);
  const items = await boss.fetch<{ sealed: string }>('platform.email', { batchSize: 2 });
  const messages = items.map(
    (i) =>
      unseal('platform.email', i.data.sealed) as { template: string; locale: string; url: string },
  );
  expect(messages.map((m) => m.template).sort()).toEqual(['reset', 'verify']);
  expect(messages.find((m) => m.template === 'verify')?.locale).toBe('he');
  const verify = new URL(messages.find((m) => m.template === 'verify')!.url);
  expect((await call('auth/verify-email' + verify.search)).status).toBe(302);
  expect((await db().select().from(user).where(eq(user.email, email)))[0].emailVerified).toBe(true);
  const token = new URL(messages.find((m) => m.template === 'reset')!.url).pathname
    .split('/')
    .pop();
  expect((await call('auth/reset-password', { token, newPassword: randomUUID() })).ok).toBe(true);
});

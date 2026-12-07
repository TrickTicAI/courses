import { beforeAll, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { apiApp } from '../../../platform/http/app';
import { db } from '../../../platform/db';
import {
  auditLog,
  courses,
  enrolments,
  orders,
  settings,
  user,
  verification,
} from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import { unseal } from '../../../platform/settings/crypto';
import { issueBuyerClaim } from '../index';
import { invitations } from '../db/schema';
import { message } from '../emails';
vi.hoisted(() => {
  process.env.SETUP_CODE = crypto.randomUUID();
  process.env.SETUP_OWNER_EMAIL = 'Owner@Example.test';
});
const owner = { email: 'owner@example.test', password: randomUUID(), name: 'Site owner' };
let ownerCookie = '',
  ownerId = '',
  sequence = 0;
async function call(
  path: string,
  method = 'GET',
  input?: unknown,
  cookie = '',
  origin = 'http://localhost',
) {
  return apiApp.request('http://localhost/api/' + path, {
    method,
    headers: {
      origin,
      cookie,
      'x-courses-peer': '192.0.2.' + ((++sequence % 240) + 1),
      'content-type': 'application/json',
    },
    ...(input === undefined ? {} : { body: JSON.stringify(input) }),
  });
}
async function check(res: Response, status: number) {
  const value = await res.json();
  expect(res.status, JSON.stringify(value.error?.code)).toBe(status);
  return value;
}
const ok = async (res: Promise<Response>, status = 200) => check(await res, status);
async function error(res: Promise<Response>, status: number, code: string) {
  const r = await res;
  const json = await check(r, status);
  expect(json.error).toEqual({ code, requestId: r.headers.get('x-request-id') });
}
async function login(email: string, password: string) {
  const res = await call('accounts/sign-in', 'POST', { email, password, locale: 'en' });
  await check(res, 200);
  return res.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
}
const patch = (section: string, value: unknown, cookie = ownerCookie) =>
  call('admin/settings', 'PATCH', { section, value }, cookie);
const mode = (mode: string, confirmEmail = false) => ok(patch('signup', { mode, confirmEmail }));
const learner = (prefix: string) => ({
  name: 'Learner',
  email: prefix + '@example.test',
  password: randomUUID(),
  locale: 'en',
});
beforeAll(async () => {
  const initial = await ok(call('setup/status'));
  expect(initial).toEqual({ state: 'unclaimed', codeConfigured: true, ownerEmailLocked: true });
  await error(call('accounts/register', 'POST', learner('premature')), 403, 'registration_closed');
  ownerId = (await ok(call('setup/claim', 'POST', { ...owner, code: process.env.SETUP_CODE }), 201))
    .id;
  ownerCookie = await login(owner.email, owner.password);
  await ok(call('setup/complete', 'POST', {}, ownerCookie));
});
it('publishes the three typed routers and rejects cross-origin settings writes', async () => {
  const { paths } = await ok(call('openapi.json'));
  expect(Object.keys(paths)).toEqual(
    expect.arrayContaining([
      '/api/setup/claim',
      '/api/accounts/register',
      '/api/admin/accounts/users/{id}',
      '/api/settings/site',
    ]),
  );
  await error(
    call(
      'admin/settings',
      'PATCH',
      { section: 'branding', value: {} },
      ownerCookie,
      'https://other.example',
    ),
    403,
    'forbidden',
  );
});
it('enforces open and invitation-only policies on both registration paths, atomically redeeming bound roles and course access', async () => {
  await mode('open');
  const direct = learner('direct');
  expect(await ok(call('accounts/register', 'POST', direct), 201)).toEqual({ next: 'sign_in' });
  await mode('invitation');
  const target = learner('invited');
  await error(call('accounts/register', 'POST', target), 403, 'registration_closed');
  expect(
    (
      await call('auth/sign-up/email', 'POST', {
        name: target.name,
        email: target.email,
        password: target.password,
      })
    ).ok,
  ).toBe(false);
  const [course] = await db()
    .insert(courses)
    .values({ slug: 'invite-course', title: 'Invited course' })
    .returning();
  const link = await ok(
    call(
      'admin/accounts/invitations',
      'POST',
      { email: target.email, locale: 'he', role: 'admin', courseId: course.id, sendEmail: true },
      ownerCookie,
    ),
    201,
  );
  expect(link.delivery).toBe('not_configured');
  expect(new URL(link.url).pathname).toBe('/he/register');
  const code = new URL(link.url).searchParams.get('code');
  await error(
    call('accounts/register', 'POST', { ...learner('other'), code }),
    403,
    'invalid_code',
  );
  const join = () => call('accounts/register', 'POST', { ...target, code });
  expect((await Promise.all([join(), join()])).map((r) => r.status).sort()).toEqual([201, 403]);
  const invited = await login(target.email, target.password);
  const me = await ok(call('accounts/profile', 'GET', undefined, invited));
  expect(me.role).toBe('admin');
  const [grant] = await db().select().from(enrolments).where(eq(enrolments.userId, me.id));
  expect(grant).toMatchObject({
    source: 'invite:' + link.id,
    status: 'active',
    courseId: course.id,
  });
  await error(patch('signup', { mode: 'open', confirmEmail: false }, invited), 403, 'forbidden');
  await error(
    call('admin/accounts/users/' + ownerId + '/reset-link', 'POST', { locale: 'en' }, invited),
    403,
    'forbidden',
  );
  const issue = () =>
    ok(call('admin/accounts/invitations', 'POST', { locale: 'en' }, ownerCookie), 201);
  const revoked = await issue(),
    expired = await issue();
  await ok(call('admin/accounts/invitations/' + revoked.id, 'DELETE', undefined, ownerCookie));
  await db()
    .update(invitations)
    .set({ expiresAt: new Date(0) })
    .where(eq(invitations.id, expired.id));
  for (const token of [revoked, expired])
    await error(
      call('accounts/register', 'POST', { ...learner('late'), code: token.code }),
      403,
      'invalid_code',
    );
});
it('requires a claim bound to a paid, unassigned order in buyers-only mode', async () => {
  await mode('buyers');
  const buyer = learner('buyer');
  const [course] = await db()
    .insert(courses)
    .values({ slug: 'paid-course', title: 'Paid course' })
    .returning();
  const [order] = await db()
    .insert(orders)
    .values({
      email: buyer.email,
      courseId: course.id,
      currency: 'USD',
      amountMinor: 200,
      status: 'paid',
    })
    .returning();
  await error(call('accounts/register', 'POST', buyer), 403, 'registration_closed');
  const link = await db().transaction((tx) => issueBuyerClaim(tx, order.id, 'en'));
  await db().update(orders).set({ status: 'refunded' }).where(eq(orders.id, order.id));
  await error(
    call('accounts/register', 'POST', { ...buyer, code: link.code }),
    403,
    'invalid_code',
  );
  await db().update(orders).set({ status: 'paid' }).where(eq(orders.id, order.id));
  await ok(call('accounts/register', 'POST', { ...buyer, code: link.code }), 201);
  const [bound] = await db().select().from(orders).where(eq(orders.id, order.id));
  const [grant] = await db().select().from(enrolments).where(eq(enrolments.userId, bound.userId!));
  expect(grant.source).toBe('order:' + order.id);
  await error(
    call('admin/accounts/users/' + bound.userId, 'DELETE', undefined, ownerCookie),
    409,
    'user_has_orders',
  );
});
it('protects the last owner, audits admin actions and revokes sessions on deactivation', async () => {
  await mode('open');
  const target = learner('managed');
  await ok(call('accounts/register', 'POST', target), 201);
  const cookie = await login(target.email, target.password);
  const [{ id }] = (
    await ok(call('admin/accounts/users?search=managed', 'GET', undefined, ownerCookie))
  ).items;
  for (const field of [{ role: 'learner' }, { banned: true }])
    await error(
      call('admin/accounts/users/' + ownerId, 'PATCH', field, ownerCookie),
      409,
      'last_owner',
    );
  await error(
    call('admin/accounts/users/' + ownerId, 'DELETE', undefined, ownerCookie),
    409,
    'last_owner',
  );
  const recovery = await ok(
    call('admin/accounts/users/' + id + '/reset-link', 'POST', { locale: 'en' }, ownerCookie),
    201,
  );
  await ok(call('admin/accounts/users/' + id, 'PATCH', { role: 'admin' }, ownerCookie));
  await error(
    call('accounts/reset', 'POST', {
      token: new URL(recovery.url).searchParams.get('token'),
      newPassword: randomUUID(),
      locale: 'en',
    }),
    400,
    'invalid_code',
  );
  await ok(call('admin/accounts/users/' + id, 'PATCH', { banned: true }, ownerCookie));
  await error(call('accounts/profile', 'GET', undefined, cookie), 401, 'unauthenticated');
  expect(
    (
      await call('accounts/sign-in', 'POST', {
        email: target.email,
        password: target.password,
        locale: 'en',
      })
    ).ok,
  ).toBe(false);
  await ok(call('admin/accounts/users/' + id, 'DELETE', undefined, ownerCookie));
  const rows = await db().select().from(auditLog).where(eq(auditLog.subject, id));
  expect(rows.filter((r) => r.actorId === ownerId).map((r) => r.action)).toEqual(
    expect.arrayContaining(['accounts.role.admin', 'accounts.deactivate', 'accounts.delete']),
  );
});
it('uses a hashed, single-use admin reset, updates the profile and revokes other sessions', async () => {
  await mode('open');
  const target = learner('recovery');
  await ok(call('accounts/register', 'POST', target), 201);
  const cookie = await login(target.email, target.password);
  const second = await login(target.email, target.password);
  await ok(
    call('accounts/profile', 'PATCH', { name: 'Updated', locale: 'he', theme: 'dark' }, cookie),
  );
  const me = await ok(call('accounts/profile', 'GET', undefined, cookie));
  expect(me).toMatchObject({ name: 'Updated', theme: 'dark', locale: 'he' });
  await ok(call('accounts/profile/revoke-other-sessions', 'POST', {}, cookie));
  await error(call('accounts/profile', 'GET', undefined, second), 401, 'unauthenticated');
  await error(
    call('accounts/request-reset', 'POST', { email: target.email, locale: 'he' }),
    503,
    'email_not_configured',
  );
  const { url } = await ok(
    call('admin/accounts/users/' + me.id + '/reset-link', 'POST', { locale: 'he' }, ownerCookie),
    201,
  );
  const token = new URL(url).searchParams.get('token')!;
  expect(JSON.stringify(await db().select().from(verification))).not.toContain(token);
  const newPassword = randomUUID();
  const reset = () => call('accounts/reset', 'POST', { token, newPassword, locale: 'he' });
  await ok(reset());
  await error(reset(), 400, 'invalid_code');
  await error(call('accounts/profile', 'GET', undefined, cookie), 401, 'unauthenticated');
  await login(target.email, newPassword);
});
it('masks credentials, rebuilds Google auth, confirms by email and queues localized reset/change notifications', async () => {
  await mode('open');
  await error(patch('signup', { mode: 'open', confirmEmail: true }), 409, 'email_not_configured');
  await error(
    call('admin/settings/test-email', 'POST', { to: owner.email, locale: 'en' }, ownerCookie),
    503,
    'email_not_configured',
  );
  await error(call('accounts/google', 'POST', { locale: 'he' }), 503, 'google_not_configured');
  const boss = await getBoss();
  await boss.createQueue('accounts.email');
  await boss.createQueue('platform.email');
  const secret = randomUUID(),
    smtp = {
      host: 'smtp.example.test',
      port: 465,
      tls: 'implicit',
      from: owner.email,
      auth: { user: 'fixture', pass: secret },
    };
  await ok(patch('smtp', smtp));
  await ok(
    patch('google', { clientId: 'fixture.apps.googleusercontent.com', clientSecret: secret }),
  );
  await ok(patch('stripe', { secretKey: secret, webhookSecret: secret }));
  const encrypted = await db().select().from(settings);
  expect(JSON.stringify(encrypted)).not.toContain(secret);
  expect(
    JSON.stringify(await ok(call('admin/settings', 'GET', undefined, ownerCookie))),
  ).not.toContain(secret);
  const look = { name: 'Clay', logo: null, favicon: null, brandColor: '#be185d' };
  await ok(patch('branding', look));
  const publicConfig = await ok(call('settings/site'));
  // The look is the name, the pictures and the brand colour: no background photos.
  expect(publicConfig.branding).toEqual(look);
  expect(publicConfig.integrations).toEqual({ google: true, stripe: true, smtp: true });
  expect(JSON.stringify(publicConfig)).not.toContain(smtp.host);
  expect(new URL((await ok(call('accounts/google', 'POST', { locale: 'he' }))).url).hostname).toBe(
    'accounts.google.com',
  );
  await mode('open', true);
  await error(patch('smtp', null), 409, 'confirmation_requires_email');
  const target = { ...learner('confirmed'), locale: 'he' };
  expect(await ok(call('accounts/register', 'POST', target), 201)).toEqual({
    next: 'confirm_email',
  });
  const signin = () =>
    call('accounts/sign-in', 'POST', {
      email: target.email,
      password: target.password,
      locale: 'he',
    });
  await error(signin(), 403, 'email_not_verified');
  async function mail() {
    const items = await boss.fetch<{ sealed: string }>('accounts.email', { batchSize: 20 });
    return items.map((i) => message.parse(unseal('accounts.email', i.data.sealed)));
  }
  const notices = await mail();
  expect(notices.map((n) => n.template).sort()).toEqual(['verify', 'welcome']);
  const verify = new URL(notices.find((n) => n.template === 'verify')!.url);
  expect((await call('auth/verify-email' + verify.search)).status).toBe(302);
  const cookie = await login(target.email, target.password);
  const replacement = randomUUID();
  await ok(
    call(
      'accounts/profile/password',
      'POST',
      { currentPassword: target.password, newPassword: replacement, locale: 'he' },
      cookie,
    ),
  );
  await ok(call('accounts/request-reset', 'POST', { email: target.email, locale: 'he' }));
  const next = await mail();
  expect(next.every((n) => n.locale === 'he')).toBe(true);
  expect(next.map((n) => n.template).sort()).toEqual(['changed', 'reset']);
  const token = new URL(next.find((n) => n.template === 'reset')!.url).searchParams.get('token');
  await ok(call('accounts/reset', 'POST', { token, newPassword: randomUUID(), locale: 'he' }));
  expect((await mail()).map((n) => n.template)).toEqual(['changed']);
  await mode('open');
  await ok(patch('google', null));
  await ok(patch('smtp', null));
  await ok(patch('stripe', null));
});

it('keeps an active owner when two owners concurrently demote themselves', async () => {
  await mode('open');
  const second = learner('co-owner');
  await ok(call('accounts/register', 'POST', second), 201);
  const [record] = await db().select().from(user).where(eq(user.email, second.email));
  await ok(call('admin/accounts/users/' + record.id, 'PATCH', { role: 'owner' }, ownerCookie));
  const secondCookie = await login(second.email, second.password);
  const demote = (id: string, cookie: string) =>
    call('admin/accounts/users/' + id, 'PATCH', { role: 'learner' }, cookie);
  const responses = await Promise.all([
    demote(ownerId, ownerCookie),
    demote(record.id, secondCookie),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await db().select().from(user).where(eq(user.role, 'owner'))).toHaveLength(1);
});

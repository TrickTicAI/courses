import { expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { apiApp } from '../../../platform/http/app';
import { getSetting } from '../../../platform/settings';
import { installation } from '../db/schema';

it('validates the installer code and locked email, rolls back a failed claim and permanently locks under concurrent requests', async () => {
  const owner = { name: 'Owner', email: 'owner@example.test', password: crypto.randomUUID() };
  const code = crypto.randomUUID();
  const send = (path: string, input: unknown, cookie = '', method = 'POST') =>
    apiApp.request('http://localhost/api/' + path, {
      method,
      headers: {
        origin: 'http://localhost',
        'content-type': 'application/json',
        'x-courses-peer': '192.0.2.2',
        cookie,
      },
      body: JSON.stringify(input),
    });
  const claim = (overrides: object = {}) => send('setup/claim', { ...owner, code, ...overrides });
  delete process.env.SETUP_CODE;
  expect((await claim()).status).toBe(403);
  process.env.SETUP_CODE = code;
  process.env.SETUP_OWNER_EMAIL = owner.email.toUpperCase();
  expect((await claim({ code: 'different' })).status).toBe(403);
  expect((await claim({ email: 'other@example.test' })).status).toBe(403);
  const legacyId = crypto.randomUUID();
  await db().insert(user).values({ id: legacyId, name: 'Legacy learner', email: owner.email });
  expect((await claim()).status).toBe(409);
  expect(await db().select().from(installation)).toHaveLength(0);
  await db().delete(user).where(eq(user.id, legacyId));
  const race = await Promise.all([claim(), claim()]);
  expect(race.map((r) => r.status).sort()).toEqual([201, 403]);
  expect(await db().select().from(user)).toHaveLength(1);
  const login = await send('accounts/sign-in', {
    email: owner.email,
    password: owner.password,
    locale: 'he',
  });
  expect(login.status).toBe(200);
  const cookie = login.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  // Choosing open sign-up in the wizard opens registration only once setup completes.
  const policy = { section: 'signup', value: { mode: 'open', confirmEmail: false } };
  expect((await send('admin/settings', policy, cookie, 'PATCH')).status).toBe(200);
  expect(await getSetting('auth.signup')).toBe(false);
  expect((await send('setup/complete', {})).status).toBe(401);
  const completions = await Promise.all([
    send('setup/complete', {}, cookie),
    send('setup/complete', {}, cookie),
  ]);
  expect(completions.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await getSetting('auth.signup')).toBe(true);
  process.env.SETUP_CODE = crypto.randomUUID();
  expect((await claim({ code: process.env.SETUP_CODE })).status).toBe(403);
  expect((await (await apiApp.request('http://localhost/api/setup/status')).json()).state).toBe(
    'completed',
  );
});

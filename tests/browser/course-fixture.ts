import { test, expect, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
// The isolated CI stack's database; promotes the synthetic author and grants the
// learner access, which belong to the accounts and billing modules' screens.
const database =
  process.env.DATABASE_URL ?? 'postgres://courses:local-courses@postgres:5432/courses';

export async function sql(text: string, values: unknown[]) {
  const client = new pg.Client({ connectionString: database });
  await client.connect();
  try {
    return await client.query(text, values);
  } finally {
    await client.end();
  }
}

export const origin = () => new URL(test.info().project.use.baseURL ?? process.env.APP_URL!).origin;

/** Waits out the auth rate limit: every browser in the stack shares one address. */
export async function post(request: APIRequestContext, path: string, data: unknown) {
  let response = await request.post(path, {data, headers:{origin:origin()}});
  if (response.status() === 429) {
    await expect.poll(async () => {
      response = await request.post(path, {data,headers:{origin:origin()}});
      return response.status();
    }, {timeout:90_000, intervals:[1000,2000,4000]}).not.toBe(429);
  }
  return response;
}

/**
 * A school ready for this journey whatever ran before: claimed and completed
 * with the installer code when still fresh, and open to sign-up.
 */
export async function prepareSchool(request: APIRequestContext) {
  const owner = { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD };
  const status = await (await request.get('/api/setup/status')).json();
  if (!owner.email || !owner.password) return; // A local run against a configured school.
  if (status.state === 'unclaimed') {
    expect(
      (
        await post(request, '/api/setup/claim', {
          code: process.env.SETUP_CODE,
          ...owner,
          name: 'Maya Owner',
        })
      ).status(),
    ).toBe(201);
  }
  expect(
    (await post(request, '/api/accounts/sign-in', { ...owner, locale: 'en' })).ok(),
  ).toBeTruthy();
  if (status.state !== 'completed') await post(request, '/api/setup/complete', {});
  const opened = await request.patch('/api/admin/settings', {
    data: { section: 'signup', value: { mode: 'open', confirmEmail: false } },
    headers: { origin: origin() },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();
  await post(request, '/api/accounts/sign-out', {});
}

/** A new account, signed in on this request context (and its browser pages). */
export async function signUp(request: APIRequestContext, name: string, locale: string) {
  const email = randomUUID() + '@example.test',
    password = randomUUID();
  const registered = await post(request, '/api/accounts/register', {
    name,
    email,
    password,
    locale,
  });
  expect(registered.status(), await registered.text()).toBe(201);
  const signedIn = await post(request, '/api/accounts/sign-in', { email, password, locale });
  expect(signedIn.ok(), await signedIn.text()).toBeTruthy();
  const [row] = (await sql('select id from users where email = $1', [email])).rows;
  return String(row.id);
}

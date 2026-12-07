import { beforeAll, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { db } from '../../../platform/db';
import { auditLog, user } from '../../../platform/db/schema';
import { apiApp } from '../../../platform/http/app';
import { setSetting } from '../../../platform/settings';
import { providerId } from '../../../platform/auth/oidc';
import { totp } from '../../../tests/browser/totp';

class Client {
  private cookies = new Map<string, string>();
  constructor(private address: string) {}
  async request(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
    const response = await apiApp.request(new URL(path, 'http://localhost').href, {
      method,
      headers: {
        origin: 'http://localhost',
        'content-type': 'application/json',
        'x-courses-peer': this.address,
        cookie: Array.from(this.cookies, ([key, value]) => key + '=' + value).join('; '),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0],
        i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return response;
  }
  async json(path: string, body?: unknown, method?: string) {
    const r = await this.request(path, body, method),
      data = await r.json();
    expect(r.ok, JSON.stringify(data)).toBe(true);
    return data;
  }
}
const owner = new Client('192.0.2.41'),
  staff = new Client('192.0.2.42');
const password = crypto.randomUUID(),
  email = 'staff@example.test';
let staffId: string;
beforeAll(async () => {
  for (const [client, role, address] of [
    [owner, 'owner', 'owner@example.test'],
    [staff, 'admin', email],
  ] as const) {
    const data = await client.json('/api/auth/sign-up/email', {
      email: address,
      password,
      name: role,
    });
    await db().update(user).set({ role }).where(eq(user.id, data.user.id));
    if (role === 'admin') staffId = data.user.id;
  }
});

it('requires an enrolled second step for admin access, accepts a recovery code and audits a reset', async () => {
  const enrollment = await owner.json('/api/auth/two-factor/enable', { password });
  const secret = new URL(enrollment.totpURI).searchParams.get('secret')!;
  await owner.json('/api/auth/two-factor/verify-totp', { code: totp(secret) });
  await owner.json('/api/admin/accounts/security', { required: true, provider: null }, 'PUT');
  expect((await staff.request('/api/admin/status')).status).toBe(403);
  const factor = await staff.json('/api/auth/two-factor/enable', { password });
  await staff.json('/api/auth/two-factor/verify-totp', {
    code: totp(new URL(factor.totpURI).searchParams.get('secret')!),
  });
  expect(await staff.json('/api/admin/status')).toMatchObject({ authorized: true });
  const fresh = new Client('192.0.2.43');
  expect(
    await fresh.json('/api/accounts/sign-in', { locale: 'en', email, password }),
  ).toMatchObject({ twoStep: true });
  expect((await fresh.request('/api/admin/status')).status).toBe(401);
  await fresh.json('/api/auth/two-factor/verify-backup-code', { code: factor.backupCodes[0] });
  expect(await fresh.json('/api/admin/status')).toMatchObject({ authorized: true });
  await owner.json('/api/admin/accounts/users/' + staffId + '/reset-factor', {});
  expect((await fresh.request('/api/admin/status')).status).toBe(401);
  expect(
    await db().select().from(auditLog).where(eq(auditLog.action, 'accounts.reset-second-step')),
  ).toMatchObject([{ subject: staffId }]);
  await owner.json('/api/admin/accounts/security', { required: false, provider: null }, 'PUT');
});

it('signs in through a discovered OpenID provider with PKCE and applies the school registration policy', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let issuer = '',
    nonce = '',
    challenge = '',
    subject = 'first';
  const clientId = 'courses-fixture',
    scope = 'openid email profile';
  const person = () => ({
    sub: subject,
    name: 'Fixture Learner',
    email: subject + '@example.test',
    email_verified: true,
  });
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, issuer).pathname;
    const reply = (data: unknown) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(data));
    };
    if (path === '/.well-known/openid-configuration')
      return reply({
        issuer,
        authorization_endpoint: issuer + '/authorize',
        token_endpoint: issuer + '/token',
        jwks_uri: issuer + '/keys',
        id_token_signing_alg_values_supported: ['RS256'],
      });
    if (path === '/keys')
      return reply({
        keys: [{ ...publicKey.export({ format: 'jwk' }), alg: 'RS256', use: 'sig', kid: 'test' }],
      });
    if (path === '/token') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const fields = new URLSearchParams(body);
      if (
        fields.get('code') !== 'fixture-code' ||
        createHash('sha256')
          .update(fields.get('code_verifier') ?? '')
          .digest('base64url') !== challenge
      ) {
        res.statusCode = 400;
        return reply({ error: 'invalid_grant' });
      }
      const now = Math.floor(Date.now() / 1000);
      const token = [
        { alg: 'RS256', kid: 'test' },
        { iss: issuer, aud: clientId, iat: now, exp: now + 300, nonce, ...person() },
      ]
        .map((v) => Buffer.from(JSON.stringify(v)).toString('base64url'))
        .join('.');
      return reply({
        token_type: 'Bearer',
        expires_in: 300,
        access_token: 'local-only',
        scope,
        id_token:
          token + '.' + sign('RSA-SHA256', Buffer.from(token), privateKey).toString('base64url'),
      });
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  issuer = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  try {
    const id = providerId(issuer);
    const signIn = {
      provider: id,
      callbackURL: 'http://localhost/en/profile',
      disableRedirect: true,
    };
    expect((await new Client('192.0.2.50').request('/api/auth/sign-in/social', signIn)).ok).toBe(
      false,
    );
    await owner.json(
      '/api/admin/accounts/security',
      {
        required: false,
        provider: { issuer, clientId, clientSecret: 'local-fixture', name: 'Local school' },
      },
      'PUT',
    );
    async function authorize(client: Client) {
      const start = await client.json('/api/auth/sign-in/social', signIn);
      const url = new URL(start.url);
      expect(url.origin).toBe(issuer);
      challenge = url.searchParams.get('code_challenge')!;
      nonce = url.searchParams.get('nonce')!;
      expect(challenge).toBeTruthy();
      expect(nonce).toBeTruthy();
      const callback = new URL(url.searchParams.get('redirect_uri')!);
      callback.searchParams.set('code', 'fixture-code');
      callback.searchParams.set('state', url.searchParams.get('state')!);
      return client.request(callback.href);
    }
    const open = new Client('192.0.2.51');
    const success = await authorize(open);
    expect(success.headers.get('location')).toBe(signIn.callbackURL);
    expect((await open.json('/api/auth/get-session')).user.email).toBe('first@example.test');
    await setSetting('settings.signupMode', 'invitation');
    const existing = new Client('192.0.2.52');
    await authorize(existing);
    expect((await existing.json('/api/auth/get-session')).user.email).toBe('first@example.test');
    subject = 'another';
    const restricted = new Client('192.0.2.53');
    await authorize(restricted);
    expect(await restricted.json('/api/auth/get-session')).toBeNull();
    expect(
      await db().select().from(user).where(eq(user.email, 'another@example.test')),
    ).toHaveLength(0);
  } finally {
    await setSetting('accounts.oidc', null);
    await setSetting('settings.signupMode', 'open');
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
});

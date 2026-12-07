import { emitEvent } from '../../modules/webhooks';
import { passkey as passkeyPlugin } from '@better-auth/passkey';
import { twoFactor as twoFactorPlugin, genericOAuth } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { isLocale } from '../i18n/locales';
import { providerId } from './oidc';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins/admin';
import { adminAc, userAc } from 'better-auth/plugins/admin/access';
import { db, type Transaction } from '../db';
import { user, session, account, verification, rateLimit, twoFactor, passkey } from '../db/schema';
import { getSetting } from '../settings';
import { bootstrap } from '../settings/bootstrap';
import { seal } from '../settings/crypto';
import { enqueue } from '../jobs';
import type { EmailMessage } from '../email';

async function authOptions(database: ReturnType<typeof db> | Transaction = db()) {
  const [google, signup, smtp, confirmEmail, oidc, mode, name] = await Promise.all([
    getSetting('auth.google', database),
    getSetting('auth.signup', database),
    getSetting('email.smtp', database),
    getSetting('auth.confirmEmail', database),
    getSetting('accounts.oidc', database),
    getSetting('settings.signupMode', database),
    getSetting('site.name', database),
  ]);
  return {
    google,
    signup: signup && mode === 'open',
    confirmEmail,
    oidc,
    name,
    mailEnabled: Boolean(smtp),
  };
}
type Options = Awaited<ReturnType<typeof authOptions>>;
function build(
  { google, signup, confirmEmail, mailEnabled, oidc, name }: Options,
  database: ReturnType<typeof db> | Transaction,
  pending?: EmailMessage[],
  onUserCreated?: (id: string) => Promise<void>,
) {
  function collect(
    template: EmailMessage['template'],
    data: { user: { email: string }; url: string },
    request?: Request,
  ) {
    if (!pending) throw Error('Email delivery requires the transactional HTTP handler');
    const requested = request?.headers.get('accept-language')?.split(',')[0]?.split(';')[0];
    const locale = isLocale(requested) ? requested : 'en';
    pending.push({ to: data.user.email, url: data.url, locale, template });
    return Promise.resolve();
  }
  const env = bootstrap();
  return betterAuth({
    appName: name,
    baseURL: env.APP_URL,
    secret: env.SECRET_KEY,
    account: { encryptOAuthTokens: true },
    verification: { storeIdentifier: 'hashed' },
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: { user, session, account, verification, rateLimit, twoFactor, passkey },
      transaction: true,
    }),
    databaseHooks: onUserCreated
      ? { user: { create: { after: async (u) => onUserCreated(u.id) } } }
      : {},
    advanced: {
      useSecureCookies: new URL(env.APP_URL).protocol === 'https:',
      ipAddress: { ipAddressHeaders: ['x-courses-client'] },
    },
    rateLimit: { enabled: true, storage: 'database' },
    emailAndPassword: {
      enabled: true,
      disableSignUp: !signup || (confirmEmail && !mailEnabled),
      requireEmailVerification: confirmEmail,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: (data, req) => collect('reset', data, req),
    },
    emailVerification: {
      sendOnSignUp: mailEnabled,
      sendVerificationEmail: (data, req) => collect('verify', data, req),
    },
    socialProviders: google
      ? { google: { ...google, disableSignUp: !signup, disableImplicitSignUp: !signup } }
      : {},
    plugins: [
      twoFactorPlugin({ issuer: name, allowPasswordless: true }),
      passkeyPlugin({
        rpName: name,
        rpID: new URL(env.APP_URL).hostname,
        origin: new URL(env.APP_URL).origin,
        authenticatorSelection: { userVerification: 'required' },
      }),
      genericOAuth({
        config: oidc
          ? [
              {
                providerId: providerId(oidc.issuer),
                name: oidc.name,
                discoveryUrl: oidc.issuer + '/.well-known/openid-configuration',
                clientId: oidc.clientId,
                clientSecret: oidc.clientSecret,
                requireIdTokenVerification: true,
                pkce: true,
                scopes: ['openid', 'email', 'profile'],
                disableSignUp: !signup,
                disableImplicitSignUp: !signup,
              },
            ]
          : [],
      }),
      admin({
        defaultRole: 'learner',
        adminRoles: ['owner', 'admin'],
        roles: { owner: adminAc, admin: adminAc, instructor: userAc, learner: userAc },
      }),
    ],
  });
}
let cached: { key: string; auth: ReturnType<typeof build> } | undefined;
function shared(options: Options) {
  const key = JSON.stringify(options);
  if (cached?.key !== key) cached = { key, auth: build(options, db()) };
  return cached.auth;
}
export async function getAuth() {
  return shared(await authOptions());
}
export async function transactionalAuth(tx: Transaction) {
  const messages: EmailMessage[] = [];
  const auth = build(await authOptions(tx), tx, messages, (id) =>
    emitEvent(tx, 'user.registered', { userId: id }),
  );
  return {
    auth,
    async handle(request: Request) {
      const response = await auth.handler(request);
      if (response.status < 400) {
        for (const message of messages)
          await enqueue(tx, 'platform.email', { sealed: seal('platform.email', message) });
      }
      return response;
    },
  };
}
export async function handleAuth(request: Request) {
  const route = new URL(request.url).pathname.replace(/\/$/, '');
  if (
    route === '/api/auth/two-factor/verify-totp' ||
    route === '/api/auth/two-factor/verify-backup-code'
  ) {
    return db().transaction(async (tx) => {
      const { auth, handle } = await transactionalAuth(tx);
      const response = await handle(request);
      if (response.ok) {
        // Enrolment rotates the session, while a step-up may retain it. Prefer the newly signed cookie.
        const updated = new Headers(request.headers);
        const cookies = new Map<string, string>();
        for (const pair of [
          ...(updated.get('cookie') ?? '').split(';'),
          ...response.headers.getSetCookie().map((s) => s.split(';')[0]),
        ]) {
          const i = pair.indexOf('=');
          if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1));
        }
        updated.set('cookie', Array.from(cookies, ([key, value]) => key + '=' + value).join('; '));
        const signed = await auth.api.getSession({ headers: updated });
        if (signed)
          await tx
            .update(session)
            .set({ secondStepVerified: true })
            .where(eq(session.id, signed.session.id));
      }
      return response;
    });
  }
  return db().transaction(async (tx) => (await transactionalAuth(tx)).handle(request));
}

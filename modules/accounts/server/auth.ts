import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import { transactionalAuth } from '../../../platform/auth';
import { clientAddress } from '../../../platform/auth/client-address';
import { limitRequest } from '../../../platform/auth/rate-limit';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { ApiProblem, type HttpEnv } from '../../../platform/http/router';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { pageUrl, queueMail } from '../emails';
import { audit, currentUser } from './identity';
import type { Locale } from './model';

export function limitPublic(headers: Headers, action: string) {
  return limitRequest(headers, 'accounts', action);
}
type Operation =
  | 'sign-in/email'
  | 'sign-in/social'
  | 'sign-out'
  | 'change-password'
  | 'reset-password'
  | 'revoke-other-sessions'
  | 'send-verification-email';
export async function authAction(
  c: Context<HttpEnv>,
  operation: Operation,
  payload: Record<string, unknown>,
  locale: Locale = 'en',
) {
  if (operation === 'sign-in/social' && !(await getSetting('auth.google')))
    throw new ApiProblem(503, 'google_not_configured');
  if (operation === 'send-verification-email' && !(await getSetting('email.smtp')))
    throw new ApiProblem(503, 'email_not_configured');
  const headers = new Headers(c.req.raw.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  headers.set('accept-language', locale);
  headers.set('x-courses-client', clientAddress(headers, await getSetting('auth.trustedProxies')));
  const request = new Request(new URL('/api/auth/' + operation, bootstrap().APP_URL), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const actor = operation === 'change-password' ? await currentUser(headers) : null;
  const response = await db().transaction(async (tx) => {
    const { auth, handle } = await transactionalAuth(tx);
    const token =
      operation === 'reset-password'
        ? await (
            await auth.$context
          ).internalAdapter.findVerificationValue('reset-password:' + payload.token)
        : null;
    const result = await handle(request);
    const id = actor ?? token?.value;
    if (result.ok && id) {
      const [target] = await tx.select().from(user).where(eq(user.id, id));
      if (target)
        await queueMail(tx, {
          template: 'changed',
          to: target.email,
          locale,
          url: pageUrl(locale, '/profile').href,
        });
      await audit(tx, id, 'accounts.password_changed', id);
    }
    return result;
  });
  for (const cookie of response.headers.getSetCookie())
    c.header('set-cookie', cookie, { append: true });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status >= 500) throw new Error('Authentication service failed');
    if (response.status === 429) throw new ApiProblem(429, 'rate_limited');
    if (result.code === 'EMAIL_NOT_VERIFIED') throw new ApiProblem(403, 'email_not_verified');
    if (operation === 'reset-password') throw new ApiProblem(400, 'invalid_code');
    if (operation === 'sign-in/email' || operation === 'change-password')
      throw new ApiProblem(401, 'invalid_credentials');
    if (response.status === 401) throw new ApiProblem(401, 'unauthenticated');
    throw new ApiProblem(400, 'auth_failed');
  }
  return result;
}

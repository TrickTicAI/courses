import { createHmac, timingSafeEqual } from 'node:crypto';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { ApiProblem } from '../../../platform/http/router';
import { getAuth } from '../../../platform/auth';
export async function mediaViewer(headers: Headers) {
  const session = await (await getAuth()).api.getSession({ headers });
  if (!session || session.user.banned) return undefined;
  return {
    id: session.user.id,
    role: session.user.role,
    email: session.user.email,
    binding: session.session.id,
  };
}
export const lifetime = 240;
function mac(resource: string, session: string, exp: number) {
  return createHmac('sha256', bootstrap().SECRET_KEY)
    .update(JSON.stringify(['media-v1', resource, session, exp]))
    .digest('base64url');
}
export function issueTicket(resource: string, session: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + lifetime;
  return exp + '.' + mac(resource, session, exp);
}
export function checkTicket(token: string, resource: string, session: string, now = Date.now()) {
  const [expiry, signature] = token.split('.');
  const exp = Number(expiry);
  const expected = Buffer.from(mac(resource, session, exp));
  const actual = Buffer.from(signature ?? '');
  if (
    !Number.isSafeInteger(exp) ||
    now >= exp * 1000 ||
    token !== expiry + '.' + signature ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
    throw new ApiProblem(403, 'media_expired');
}

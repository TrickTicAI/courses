import type { MiddlewareHandler } from 'hono';
import type { HttpEnv } from '../http/router';
import { failure } from '../http/router';
import { appSession } from './admin-session';
export const requireAdmin: MiddlewareHandler<HttpEnv> = async (c, next) => {
  const current = await appSession(c.req.raw.headers);
  // Deactivation deletes sessions; refuse a deactivated account even if one survived.
  if (!current || current.user.banned) return failure(c, 401, 'unauthenticated');
  if (current.needsSecondStep) return failure(c, 403, 'second_step_required');
  if (!['owner', 'admin'].includes(current.user.role ?? '')) return failure(c, 403, 'forbidden');
  await next();
};

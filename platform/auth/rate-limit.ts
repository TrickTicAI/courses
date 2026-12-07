import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '../db';
import { rateLimit } from '../db/schema';
import { ApiProblem } from '../http/router';
import { getSetting } from '../settings';
import { clientAddress } from './client-address';

/**
 * A fixed-window counter per action and client address, kept in Better Auth's
 * `rate_limits` table. The client address is the socket peer, or the forwarded
 * address when the peer is a trusted proxy (see client-address.ts). Throws 429
 * `rate_limited` once `max` requests arrived within `windowMs`.
 */
export async function limitRequest(
  headers: Headers,
  namespace: string,
  action: string,
  max = 15,
  windowMs = 60_000,
) {
  const address = clientAddress(headers, await getSetting('auth.trustedProxies'));
  const id =
    namespace +
    ':' +
    createHash('sha256')
      .update(action + ' ' + address)
      .digest('hex');
  return limitCounter(id, max, windowMs);
}

export async function limitCounter(id: string, max: number, windowMs = 60_000) {
  // One persistent counter per action/address. The database serializes concurrent increments.
  const now = Date.now();
  const [row] = await db()
    .insert(rateLimit)
    .values({ id, key: id, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.id,
      set: {
        count: sql`case when ${rateLimit.lastRequest} <= ${now - windowMs} then 1 else ${rateLimit.count}+1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} <= ${now - windowMs} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  if (row.count > max) throw new ApiProblem(429, 'rate_limited');
}

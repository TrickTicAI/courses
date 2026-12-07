import { randomBytes } from 'node:crypto';
import { eq, desc, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { administrative, audit } from '../../accounts';
import { seal } from '../../../platform/settings/crypto';
import { ApiProblem } from '../../../platform/http/router';
import { enqueue } from '../../../platform/jobs';
import { subscriptions, deliveries, attempts } from '../db/schema';
import { destination } from './delivery';
import type { subscriptionInput } from '../model';

export function register(headers: Headers, input: z.infer<typeof subscriptionInput>) {
  return administrative(headers, true, async (tx, actor) => {
    const id = crypto.randomUUID(),
      secret = randomBytes(32).toString('base64url');
    await tx
      .insert(subscriptions)
      .values({
        id,
        url: destination(input.url).href,
        events: [...new Set(input.events)],
        secret: seal('webhooks.' + id, secret),
      });
    await audit(tx, actor.id, 'webhook.created', id);
    return { id, secret };
  });
}
export function overview(headers: Headers) {
  return administrative(headers, true, async (tx) => {
    const endpoints = await tx
      .select({
        id: subscriptions.id,
        url: subscriptions.url,
        enabled: subscriptions.enabled,
        events: subscriptions.events,
      })
      .from(subscriptions);
    const recent = await tx
      .select({
        id: deliveries.id,
        endpointId: deliveries.endpointId,
        event: deliveries.event,
        status: deliveries.status,
        at: deliveries.createdAt,
      })
      .from(deliveries)
      .orderBy(desc(deliveries.createdAt))
      .limit(100);
    const logs = recent.length
      ? await tx
          .select()
          .from(attempts)
          .where(
            inArray(
              attempts.deliveryId,
              recent.map((d) => d.id),
            ),
          )
          .orderBy(desc(attempts.at))
      : [];
    return {
      endpoints,
      deliveries: recent.map((d) => ({
        ...d,
        at: d.at.toISOString(),
        attempts: logs
          .filter((a) => a.deliveryId === d.id)
          .map((a) => ({ at: a.at.toISOString(), httpStatus: a.httpStatus, response: a.response })),
      })),
    };
  });
}
export function enable(headers: Headers, id: string, enabled: boolean) {
  return administrative(headers, true, async (tx, actor) => {
    const rows = await tx
      .update(subscriptions)
      .set({ enabled })
      .where(eq(subscriptions.id, id))
      .returning({ id: subscriptions.id });
    if (!rows.length) throw new ApiProblem(404, 'not_found');
    await audit(tx, actor.id, enabled ? 'webhook.enabled' : 'webhook.disabled', id);
    return { ok: true };
  });
}
export function resend(headers: Headers, id: string) {
  return administrative(headers, true, async (tx, actor) => {
    const [prior] = await tx.select().from(deliveries).where(eq(deliveries.id, id));
    if (!prior) throw new ApiProblem(404, 'not_found');
    const [endpoint] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, prior.endpointId))
      .for('share');
    if (!endpoint.enabled) throw new ApiProblem(409, 'webhook_disabled');
    const { endpointId, eventId, event, data, createdAt } = prior;
    const [row] = await tx
      .insert(deliveries)
      .values({ endpointId, eventId, event, data, createdAt })
      .returning({ id: deliveries.id });
    if (!(await enqueue(tx, 'webhooks.deliver', row))) throw Error('Webhook queue unavailable');
    await audit(tx, actor.id, 'webhook.resent', row.id);
    return row;
  });
}

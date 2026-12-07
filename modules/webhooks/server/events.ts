import { and, arrayContains, eq } from 'drizzle-orm';
import type { Transaction } from '../../../platform/db';
import { enqueue } from '../../../platform/jobs';
import { deliveries, subscriptions } from '../db/schema';
import type { EventName } from '../model';
export async function emitEvent(tx: Transaction, event: EventName, data: Record<string, string>) {
  const endpoints = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(and(eq(subscriptions.enabled, true), arrayContains(subscriptions.events, [event])));
  const eventId = crypto.randomUUID();
  for (const endpoint of endpoints) {
    const [delivery] = await tx
      .insert(deliveries)
      .values({ endpointId: endpoint.id, eventId, event, data })
      .returning({ id: deliveries.id });
    if (!(await enqueue(tx, 'webhooks.deliver', delivery)))
      throw Error('Webhook queue unavailable');
  }
}

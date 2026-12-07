import { and, eq } from 'drizzle-orm';
import type { Transaction } from '../../platform/db';
import { deliveries, optOuts, mailGroups, mailMembers } from './db/schema';

export async function broadcastRecords(tx: Transaction, id: string) {
  const [preference] = await tx.select().from(optOuts).where(eq(optOuts.userId, id));
  const history = await tx
    .select({ campaignId: deliveries.campaignId, status: deliveries.status })
    .from(deliveries)
    .where(eq(deliveries.userId, id));
  const groups = await tx
    .select({ name: mailGroups.name })
    .from(mailMembers)
    .innerJoin(mailGroups, eq(mailGroups.id, mailMembers.groupId))
    .where(eq(mailMembers.userId, id));
  return { unsubscribed: Boolean(preference), history, groups };
}
export async function stopPersonalBroadcasts(tx: Transaction, id: string) {
  // Delivery history keeps anonymous totals. The foreign key removes its link to the account.
  await tx
    .update(deliveries)
    .set({ status: 'skipped' })
    .where(and(eq(deliveries.userId, id), eq(deliveries.status, 'pending')));
}

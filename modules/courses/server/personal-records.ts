import { eq } from 'drizzle-orm';
import type { Transaction } from '../../../platform/db';
import { activity, attempts, certificates, grants, notifications, progress } from '../db/schema';
export async function learnerRecords(tx: Transaction, id: string) {
  return {
    activity: await tx.select().from(activity).where(eq(activity.userId, id)),
    attempts: await tx.select().from(attempts).where(eq(attempts.userId, id)),
    certificates: await tx.select().from(certificates).where(eq(certificates.userId, id)),
    grants: await tx.select().from(grants).where(eq(grants.userId, id)),
    notifications: await tx.select().from(notifications).where(eq(notifications.userId, id)),
    progress: await tx.select().from(progress).where(eq(progress.userId, id)),
  };
}

import { and, eq } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { preferences, type TeachingNotice } from '../db/schema';
export function choices(userId: string) {
  return db().select().from(preferences).where(eq(preferences.userId, userId));
}
export async function setChoice(
  tx: Transaction,
  userId: string,
  kind: TeachingNotice,
  enabled: boolean,
) {
  await tx
    .insert(preferences)
    .values({ userId, kind, enabled })
    .onConflictDoUpdate({ target: [preferences.userId, preferences.kind], set: { enabled } });
}
export async function accepts(tx: Transaction, userId: string, kind: TeachingNotice) {
  const [row] = await tx
    .select()
    .from(preferences)
    .where(and(eq(preferences.userId, userId), eq(preferences.kind, kind)));
  return row?.enabled ?? true;
}

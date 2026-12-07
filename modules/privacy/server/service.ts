import { and, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import {
  user,
  session,
  account,
  verification,
  enrolments,
  orders,
  mediaAssets,
  auditLog,
  passkey,
} from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import {
  accountPreferences,
  administrative,
  audit,
  currentUser,
  removePersonalInvitations,
} from '../../accounts';
import { billingEvents, billingPayments, eraseQueuedBillingMail } from '../../billing';
import { broadcastRecords, stopPersonalBroadcasts } from '../../broadcasts';
import { eraseAccountMail } from './mail';
import { learnerRecords } from '../../courses';
import { erasureRequests } from '../db/schema';
async function target(tx: Transaction, id: string) {
  const [row] = await tx.select().from(user).where(eq(user.id, id)).for('update');
  if (!row) throw new ApiProblem(404, 'not_found');
  return row;
}
function manage(actor: typeof user.$inferSelect, person: typeof user.$inferSelect) {
  if (actor.role !== 'owner' && person.role !== 'learner') throw new ApiProblem(403, 'forbidden');
}
function orderMatch(person: typeof user.$inferSelect) {
  return or(
    eq(orders.userId, person.id),
    person.emailVerified ? and(isNull(orders.userId), eq(orders.email, person.email)) : undefined,
  );
}
async function exportRecords(tx: Transaction, actorId: string, person: typeof user.$inferSelect) {
  const id = person.id;
  const purchases = await tx.select().from(orders).where(orderMatch(person));
  const ids = purchases.map((p) => p.id);
  await audit(tx, actorId, 'privacy.export', id);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: person,
    broadcasts: await broadcastRecords(tx, id),
    deletionRequest:
      (
        await tx
          .select({ requestedAt: erasureRequests.requestedAt })
          .from(erasureRequests)
          .where(eq(erasureRequests.userId, id))
      )[0] ?? null,
    preferences:
      (await tx.select().from(accountPreferences).where(eq(accountPreferences.userId, id)))[0] ??
      null,
    signIns: await tx
      .select({ provider: account.providerId, createdAt: account.createdAt })
      .from(account)
      .where(eq(account.userId, id)),
    devices: await tx
      .select({ label: passkey.name, createdAt: passkey.createdAt })
      .from(passkey)
      .where(eq(passkey.userId, id)),
    sessions: await tx
      .select({
        createdAt: session.createdAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      })
      .from(session)
      .where(eq(session.userId, id)),
    enrolments: await tx.select().from(enrolments).where(eq(enrolments.userId, id)),
    learning: await learnerRecords(tx, id),
    media: await tx.select().from(mediaAssets).where(eq(mediaAssets.ownerId, id)),
    orders: purchases,
    payments: await tx
      .select({
        orderId: billingPayments.orderId,
        title: billingPayments.title,
        paidAt: billingPayments.paidAt,
        refunded: billingPayments.reversedMinor,
      })
      .from(billingPayments)
      .where(inArray(billingPayments.orderId, ids)),
    events: await tx.select().from(billingEvents).where(inArray(billingEvents.orderId, ids)),
    activity: await tx
      .select({ action: auditLog.action, createdAt: auditLog.createdAt })
      .from(auditLog)
      .where(or(eq(auditLog.actorId, id), eq(auditLog.subject, id))),
  };
}
export async function personalExport(headers: Headers, id?: string) {
  if (id)
    return administrative(headers, false, async (tx, actor) => {
      const p = await target(tx, id);
      manage(actor, p);
      return exportRecords(tx, actor.id, p);
    });
  const self = await currentUser(headers);
  return db().transaction(async (tx) => exportRecords(tx, self, await target(tx, self)));
}
export async function requestErasure(headers: Headers) {
  const id = await currentUser(headers);
  await db().transaction(async (tx) => {
    await target(tx, id);
    const added = await tx
      .insert(erasureRequests)
      .values({ userId: id })
      .onConflictDoNothing()
      .returning();
    if (added.length) await audit(tx, id, 'privacy.request-deletion', id);
  });
}
export function erasePerson(headers: Headers, id: string) {
  return administrative(headers, false, async (tx, actor) => {
    const person = await target(tx, id);
    manage(actor, person);
    if (
      person.role === 'owner' &&
      !person.banned &&
      !(
        await tx
          .select({ id: user.id })
          .from(user)
          .where(and(ne(user.id, id), eq(user.role, 'owner'), eq(user.banned, false)))
          .limit(1)
      ).length
    )
      throw new ApiProblem(409, 'last_owner');
    const orderIds = (
      await tx.select({ id: orders.id }).from(orders).where(orderMatch(person)).for('update')
    ).map((o) => o.id);
    await removePersonalInvitations(tx, person, orderIds);
    await stopPersonalBroadcasts(tx, id);
    await eraseAccountMail(tx, person.email);
    await eraseQueuedBillingMail(tx, person, orderIds);
    await tx
      .update(orders)
      .set({ userId: null, email: 'erased@redacted.invalid' })
      .where(inArray(orders.id, orderIds));
    await tx
      .update(billingPayments)
      .set({ checkoutUrl: null })
      .where(inArray(billingPayments.orderId, orderIds));
    await tx.delete(verification).where(eq(verification.value, id));
    await audit(tx, actor.id, 'privacy.delete', id);
    await tx.delete(user).where(eq(user.id, id));
  });
}
export function pendingErasure(headers: Headers) {
  return administrative(headers, false, async (tx, actor) =>
    tx
      .select({ id: user.id, name: user.name, email: user.email })
      .from(erasureRequests)
      .innerJoin(user, eq(user.id, erasureRequests.userId))
      .where(actor.role === 'owner' ? undefined : eq(user.role, 'learner'))
      .orderBy(desc(erasureRequests.requestedAt)),
  );
}

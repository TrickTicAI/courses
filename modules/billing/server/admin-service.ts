import { and, eq, sql } from 'drizzle-orm';
import { z } from '@hono/zod-openapi';
import { db } from '../../../platform/db';
import { auditLog, courses, user } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { CommerceError } from '../../orders';
import { billingManualGrants } from '../db/schema';
import { lockedOrder, applyPaymentEvent } from './fulfilment';
import { queueMail } from './mail';
import { buyerAccounts, courseAccess } from './peers';
import { coursePrice } from './prices';
import { paymentProvider, providerCall, webhookAddress } from './provider';
export async function connection() {
  const config = await getSetting('payments.stripe');
  return {
    configured: !!config,
    testMode: config ? config.secretKey.includes('_test_') : null,
    webhookUrl: webhookAddress(),
  };
}
export { accessInput } from './access-input';
import { accessInput } from './access-input';
export async function manualAccess(
  input: z.infer<typeof accessInput>,
  grant: boolean,
  actorId: string,
) {
  const [smtp, defaultCurrency] = await Promise.all([
    getSetting('email.smtp'),
    getSetting('site.currency'),
  ]);
  return db().transaction(async (tx) => {
    const [learner] = await tx
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.email, input.email.trim().toLowerCase()));
    if (!learner) throw new CommerceError(404, 'learner_not_found');
    const course = await coursePrice(input.courseId, true, tx, defaultCurrency);
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (grant && expiresAt && expiresAt <= new Date())
      throw new CommerceError(400, 'expiry_in_past');
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${learner.id + ':' + course.courseId},1))`,
    );
    const predicate = and(
      eq(billingManualGrants.userId, learner.id),
      eq(billingManualGrants.courseId, course.courseId),
    );
    const [old] = await tx.select().from(billingManualGrants).where(predicate);
    if (
      (!grant && !old?.active) ||
      (grant && old?.active && old.expiresAt?.getTime() === expiresAt?.getTime())
    )
      return { changed: false, notification: 'unchanged' as const };
    const locale = input.locale ?? (await (await buyerAccounts()).getAccountLocale(learner.id, tx));
    const identity = { userId: learner.id, courseId: course.courseId, source: 'manual' };
    const peer = await courseAccess();
    // Serialize the first-access decision with the course module's source changes.
    await tx
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.id, course.courseId))
      .for('no key update');
    const firstAccess = grant && !(await peer.hasCourseAccess(learner.id, course.courseId, tx));
    if (grant) await peer.grantCourseAccess(tx, { ...identity, expiresAt, locale });
    else await peer.revokeCourseAccess(tx, identity);
    const state = { expiresAt: grant ? expiresAt : null, active: grant };
    await tx
      .insert(billingManualGrants)
      .values({ userId: learner.id, courseId: course.courseId, ...state })
      .onConflictDoUpdate({
        target: [billingManualGrants.userId, billingManualGrants.courseId],
        set: state,
      });
    await tx.insert(auditLog).values({
      actorId,
      action: grant ? 'billing.access.grant' : 'billing.access.revoke',
      subject: course.courseId + ':' + learner.id,
    });
    // First activation already enqueues the course module's access notice and email.
    if (firstAccess)
      return {
        changed: true,
        notification: smtp ? ('queued' as const) : ('not_configured' as const),
      };
    const notification = await queueMail(
      tx,
      {
        template: grant ? 'granted' : 'revoked',
        locale,
        to: learner.email,
        title: course.title,
        expiresAt: grant ? expiresAt?.toISOString() : undefined,
      },
      !!smtp,
    );
    return { changed: true, notification };
  });
}
export async function refundOrder(id: string, actorId: string) {
  return db().transaction(async (tx) => {
    const row = await lockedOrder(tx, id);
    if (
      row.order.status === 'refunded' &&
      (row.payment.disputed || row.payment.reversedMinor === row.order.amountMinor)
    )
      return { status: row.payment.disputed ? ('disputed' as const) : ('refunded' as const) };
    const intentId = row.payment.intentId;
    if (!['paid', 'refunded'].includes(row.order.status) || !intentId)
      throw new CommerceError(409, 'order_not_refundable');
    const provider = await paymentProvider(row.payment.provider);
    if (provider.testMode !== row.payment.testMode)
      throw new CommerceError(409, 'wrong_payment_mode');
    const result = await providerCall(() => provider.refund(id, intentId));
    if (result === 'pending') return { status: 'refund_pending' as const };
    await applyPaymentEvent(
      tx,
      row,
      {
        id: 'refund:' + id,
        orderId: id,
        intentId,
        at: new Date(),
        kind: 'admin.refund',
        action: 'refunded',
      },
      false,
    );
    await tx.insert(auditLog).values({ actorId, action: 'billing.refund', subject: id });
    return { status: 'refunded' as const };
  });
}

export async function recordGrowDispute(orderId: string, reference: string, actorId: string) {
  return db().transaction(async (tx) => {
    const row = await lockedOrder(tx, orderId);
    if (row.payment.provider !== 'grow' || !row.payment.intentId)
      throw new CommerceError(409, 'order_not_refundable');
    if (row.payment.disputed) return;
    if (!['paid', 'refunded'].includes(row.order.status))
      throw new CommerceError(409, 'order_not_refundable');
    const gateway = await paymentProvider('grow');
    if (gateway.testMode !== row.payment.testMode || !gateway.confirmDispute)
      throw new CommerceError(409, 'wrong_payment_mode');
    await providerCall(() => gateway.confirmDispute!(orderId, row.payment.intentId!));
    await applyPaymentEvent(
      tx,
      row,
      {
        id: 'grow:dispute:' + orderId,
        kind: 'grow.disputed',
        action: 'disputed',
        orderId,
        intentId: row.payment.intentId,
        at: new Date(),
      },
      false,
    );
    await tx
      .insert(auditLog)
      .values({ actorId, action: 'grow.disputed', subject: orderId + ' ' + reference });
  });
}

import { isLocale } from '../../../platform/i18n/locales';
import { emitEvent } from '../../webhooks';
import { eq, sql } from 'drizzle-orm';
import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { db, type Transaction } from '../../../platform/db';
import { orders, user } from '../../../platform/db/schema';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { getSetting } from '../../../platform/settings';
import { settleCoupon } from '../../coupons';
import { CommerceError } from '../../orders';
import { billingPayments, billingEvents, billingPlans } from '../db/schema';
import { orderCourseIds } from './offers';
import { applyPlanEvent, syncPlanAccess } from './plans';
import { settleCommission } from './affiliates';
import { issueInvoice, issueCredit } from './documents';
import { queueMail } from './mail';
import { buyerAccounts, courseAccess } from './peers';
import { stripeBilling, providerCall, type PaymentEvent } from './provider';

// A publication and the first all-courses grant must observe one another. Sales share
// this lock, while publishing takes it exclusively before locking the course row.
export async function lockSellingCatalog(tx:Transaction,publishing=false){
  await tx.execute(publishing?sql`select pg_advisory_xact_lock(86472,13)`:sql`select pg_advisory_xact_lock_shared(86472,13)`);
}
export async function lockedOrder(tx: Transaction, id: string) {
  await lockSellingCatalog(tx);
  const [row] = await tx
    .select({ order: orders, payment: billingPayments })
    .from(orders)
    .innerJoin(billingPayments, eq(orders.id, billingPayments.orderId))
    .where(eq(orders.id, id))
    .for('update');
  if (!row) throw new CommerceError(404, 'order_not_found');
  return row;
}
type Locked = Awaited<ReturnType<typeof lockedOrder>>;
export async function pay(
  tx: Transaction,
  { order, payment }: Locked,
  at: Date,
  mailEnabled: boolean,
) {
  const locale = isLocale(payment.locale) ? payment.locale : 'en';
  const [existing] = await tx
    .select({ id: user.id, verified: user.emailVerified })
    .from(user)
    .where(eq(user.email, order.email));
  const userId = order.userId ?? (existing?.verified ? existing.id : null);
  await tx.update(orders).set({ status: 'paid', userId }).where(eq(orders.id, order.id));
  await tx.update(billingPayments).set({ paidAt: at }).where(eq(billingPayments.orderId, order.id));
  await emitEvent(tx, 'order.paid', { orderId: order.id, courseId: order.courseId });
  await settleCoupon(tx, order.id, 'used');

  const base = { locale, to: order.email, title: payment.title } as const;
  let claimUrl: string | undefined;
  if (userId && !payment.planOrderId) {
    const peer = await courseAccess();
    for (const courseId of await orderCourseIds(tx, order.id, order.courseId))
      await peer.grantCourseAccess(tx, { userId, courseId, source: 'order:' + order.id, locale });
  } else if (!userId && existing)
    claimUrl = new URL(
      '/' + locale + '/checkout/' + order.id + '?claim=existing',
      bootstrap().APP_URL,
    ).href;
  else if (!userId)
    claimUrl = (await (await buyerAccounts()).issueBuyerClaim(tx, order.id, locale)).url;
  if (!payment.planOrderId) await issueInvoice(tx, { order, payment }, at);
  await settleCommission(tx, payment, order.amountMinor, 0, order.currency);
  await queueMail(
    tx,
    { ...base, template: 'confirmation', orderId: order.id, claimUrl },
    mailEnabled,
  );
  if (order.amountMinor > 0)
    await queueMail(
      tx,
      {
        ...base,
        template: 'receipt',
        orderId: order.id,
        currency: order.currency,
        amountMinor: order.amountMinor,
        taxMinor: payment.taxMinor,
      },
      mailEnabled,
    );
}
export async function applyPaymentEvent(
  tx: Transaction,
  row: Locked,
  event: PaymentEvent,
  mailEnabled: boolean,
) {
  const { order, payment } = row;
  if (
    (event.intentId && payment.intentId && event.intentId !== payment.intentId) ||
    (event.sessionId && payment.sessionId && event.sessionId !== payment.sessionId)
  )
    throw new CommerceError(409, 'provider_reference_mismatch');
  const reversal = event.action === 'refunded' || event.action === 'disputed';
  // A refund can arrive before settlement. Recover Stripe's final tax before issuing either document.
  if (
    reversal &&
    !payment.paidAt &&
    payment.provider === 'stripe' &&
    payment.taxMode === 'stripe' &&
    !event.plan
  ) {
    if (!payment.sessionId) throw new CommerceError(409, 'provider_reference_mismatch');
    const stripe = await stripeBilling();
    const session = await providerCall(() =>
      stripe.client.checkout.sessions.retrieve(payment.sessionId!),
    );
    if (
      session.payment_intent !== event.intentId ||
      session.metadata?.courses_order_id !== order.id ||
      session.amount_total == null ||
      !session.currency
    )
      throw new CommerceError(409, 'provider_reference_mismatch');
    const factor = ['isk', 'ugx'].includes(session.currency) ? 100 : 1;
    event = {
      ...event,
      amountMinor: session.amount_total / factor,
      taxMinor: (session.total_details?.amount_tax ?? 0) / factor,
      currency: session.currency.toUpperCase(),
    };
  }
  if (event.action === 'paid' || (reversal && event.amountMinor !== undefined)) {
    const total = event.amountMinor,
      tax = event.taxMinor ?? 0;
    const quoted = payment.quotedMinor ?? order.amountMinor;
    const expected =
      payment.taxMode === 'stripe' && payment.provider === 'stripe'
        ? quoted + (payment.taxBehavior === 'exclusive' ? tax : 0)
        : order.amountMinor;
    if (
      total !== expected ||
      !Number.isSafeInteger(total) ||
      total < 0 ||
      total > 99_999_999 ||
      !Number.isSafeInteger(tax) ||
      tax < 0 ||
      tax > total ||
      event.currency !== order.currency ||
      !event.intentId
    )
      throw new CommerceError(409, 'payment_amount_mismatch');
    if (payment.taxMode === 'stripe' && payment.provider === 'stripe' && !payment.paidAt) {
      await tx.update(orders).set({ amountMinor: total }).where(eq(orders.id, order.id));
      await tx
        .update(billingPayments)
        .set({ taxMinor: tax })
        .where(eq(billingPayments.orderId, order.id));
      order.amountMinor = total;
      payment.taxMinor = tax;
    }
  }
  const [newEvent] = await tx
    .insert(billingEvents)
    .values({
      id: event.id,
      orderId: order.id,
      kind: event.kind,
      occurredAt: event.at,
      status: order.status,
    })
    .onConflictDoNothing()
    .returning({ id: billingEvents.id });
  if (!newEvent) return;
  if (event.intentId || event.sessionId)
    await tx
      .update(billingPayments)
      .set({
        intentId: event.intentId ?? payment.intentId,
        sessionId: event.sessionId ?? payment.sessionId,
      })
      .where(eq(billingPayments.orderId, order.id));
  if (event.action === 'paid' && order.status === 'refunded' && !payment.paidAt) {
    await tx
      .update(billingPayments)
      .set({ paidAt: event.at })
      .where(eq(billingPayments.orderId, order.id));
  }
  let status: string = payment.disputed ? 'disputed' : order.status;
  if (event.action === 'paid' && order.status !== 'paid' && order.status !== 'refunded') {
    await pay(tx, row, event.at, mailEnabled);
    status = 'paid';
  } else if (event.action === 'refunded' || event.action === 'disputed') {
    const disputed = payment.disputed || event.action === 'disputed';
    if (order.status !== 'refunded') {
      if (order.userId && !payment.planOrderId) {
        const peer = await courseAccess();
        for (const courseId of await orderCourseIds(tx, order.id, order.courseId))
          await peer.revokeCourseAccess(tx, {
            userId: order.userId,
            courseId,
            source: 'order:' + order.id,
          });
      }
      await tx.update(orders).set({ status: 'refunded' }).where(eq(orders.id, order.id));
      if (payment.planOrderId) {
        await tx
          .update(billingPlans)
          .set({
            endedAt: event.at,
            paidCount: sql`greatest(0,${billingPlans.paidCount}-${payment.paidAt ? 1 : 0})`,
          })
          .where(eq(billingPlans.orderId, payment.planOrderId));
        await syncPlanAccess(tx, await lockedOrder(tx, payment.planOrderId));
      }
      await emitEvent(tx, 'order.refunded', { orderId: order.id, courseId: order.courseId });
      // Reversal itself proves a payment was taken, even before its completion webhook.
      await settleCoupon(tx, order.id, 'used');
    }
    const reversedMinor = Math.max(
      payment.reversedMinor,
      Math.min(order.amountMinor, event.reversedMinor ?? order.amountMinor),
    );
    await settleCommission(tx, payment, order.amountMinor, reversedMinor, order.currency);
    await issueCredit(tx, row, event.at, payment.reversedMinor, reversedMinor);
    await tx
      .update(billingPayments)
      .set({ disputed, reversedMinor })
      .where(eq(billingPayments.orderId, order.id));
    status = disputed ? 'disputed' : 'refunded';
  } else if (event.action === 'cancelled' && order.status === 'pending') {
    await tx.update(orders).set({ status: 'cancelled' }).where(eq(orders.id, order.id));
    await settleCoupon(tx, order.id, 'released');
    status = 'cancelled';
  }
  await tx.update(billingEvents).set({ status }).where(eq(billingEvents.id, event.id));
}
export async function acceptEvent(
  event: PaymentEvent,
  testMode: boolean,
  name: 'stripe' | 'grow' = 'stripe',
) {
  const mailEnabled = !!(await getSetting('email.smtp'));
  await db().transaction(async (tx) => {
    const row = await lockedOrder(tx, event.orderId);
    if (row.payment.provider !== name) throw new CommerceError(409, 'provider_reference_mismatch');
    if (row.payment.testMode !== testMode) throw new CommerceError(409, 'wrong_payment_mode');
    if (event.plan) await applyPlanEvent(tx, row, event, mailEnabled);
    else await applyPaymentEvent(tx, row, event, mailEnabled);
  });
}

export async function claimExistingOrder(
  orderId: string,
  actor: { id: string; email: string; emailVerified: boolean } | null,
  locale: InterfaceLocale,
) {
  if (!actor) throw new CommerceError(401, 'unauthenticated');
  if (!actor.emailVerified) throw new CommerceError(403, 'verify_email');
  return db().transaction(async (tx) => {
    const { order } = await lockedOrder(tx, orderId);
    if (order.email !== actor.email.toLowerCase() || (order.userId && order.userId !== actor.id))
      throw new CommerceError(404, 'order_not_found');
    if (order.status !== 'paid') throw new CommerceError(409, 'order_not_paid');
    if (!order.userId) {
      await tx.update(orders).set({ userId: actor.id }).where(eq(orders.id, order.id));
      const peer = await courseAccess();
      for (const courseId of await orderCourseIds(tx, order.id, order.courseId))
        await peer.grantCourseAccess(tx, {
          userId: actor.id,
          courseId,
          source: 'order:' + order.id,
          locale,
        });
      await tx
        .insert(billingEvents)
        .values({
          id: 'claim:' + orderId,
          orderId,
          kind: 'purchase.claimed',
          status: 'paid',
          occurredAt: new Date(),
        });
    }
    return { orderId, courseId: order.courseId };
  });
}

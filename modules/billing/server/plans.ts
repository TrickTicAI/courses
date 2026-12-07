import { isLocale } from '../../../platform/i18n/locales';
import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { and, asc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { db, type Transaction } from '../../../platform/db';
import { courses, orders, auditLog } from '../../../platform/db/schema';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { CommerceError } from '../../orders';
import { billingPlans, billingOrderCourses, billingPayments, billingEvents } from '../db/schema';
import { courseAccess } from './peers';
import { issueInvoice } from './documents';
import { orderCourseIds } from './offers';
import { stripeBilling, providerCall, type PaymentEvent } from './provider';
import { applyPaymentEvent, lockedOrder } from './fulfilment';
type Locked = Awaited<ReturnType<typeof lockedOrder>>;

export async function syncPlanAccess(tx: Transaction, root: Locked) {
  const { order, payment } = root;
  if (!order.userId) return;
  const [plan] = await tx.select().from(billingPlans).where(eq(billingPlans.orderId, order.id));
  const complete =
    payment.kind === 'instalment' && plan.paidCount >= (payment.instalments ?? Infinity);
  const grant =
    order.status !== 'refunded' &&
    (plan.keepAccess || (plan.paidCount > 0 && (!plan.endedAt || complete)));
  if (payment.allCourses) {
    const catalog = await tx
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.status, 'published'))
      .orderBy(asc(courses.id));
    if (catalog.length)
      await tx
        .insert(billingOrderCourses)
        .values(catalog.map((c) => ({ orderId: order.id, courseId: c.id })))
        .onConflictDoNothing();
  }
  const peer = await courseAccess();
  for (const courseId of await orderCourseIds(tx, order.id, order.courseId)) {
    const identity = { userId: order.userId, courseId, source: 'plan:' + order.id };
    if (grant)
      await peer.grantCourseAccess(tx, {
        ...identity,
        expiresAt: complete || plan.keepAccess ? null : plan.cancelAt,
        locale: isLocale(payment.locale) ? payment.locale : 'en',
      });
    else await peer.revokeCourseAccess(tx, identity);
  }
}
export async function grantNewCatalogCourse(tx: Transaction, courseId: string) {
  const rows = await tx
    .select({ id: billingPlans.orderId })
    .from(billingPlans)
    .innerJoin(billingPayments, eq(billingPayments.orderId, billingPlans.orderId))
    .where(
      and(
        eq(billingPayments.allCourses, true),
        sql`${billingPlans.paidCount}>0 and ${billingPlans.endedAt} is null`,
      ),
    )
    .orderBy(asc(billingPlans.orderId));
  for (const { id } of rows) {
    const root = await lockedOrder(tx, id);
    await tx.insert(billingOrderCourses).values({ orderId: id, courseId }).onConflictDoNothing();
    const [plan] = await tx.select().from(billingPlans).where(eq(billingPlans.orderId, id));
    if (
      root.order.status === 'paid' &&
      root.order.userId &&
      (!plan.cancelAt || plan.cancelAt > new Date())
    ) {
      await (
        await courseAccess()
      ).grantCourseAccess(tx, {
        userId: root.order.userId,
        courseId,
        source: 'plan:' + id,
        expiresAt: plan.cancelAt,
        locale: isLocale(root.payment.locale) ? root.payment.locale : 'en',
      });
    }
  }
}
export async function applyPlanEvent(
  tx: Transaction,
  root: Locked,
  event: PaymentEvent,
  mail: boolean,
) {
  const { order, payment } = root,
    details = event.plan!;
  const [plan] = await tx
    .select()
    .from(billingPlans)
    .where(eq(billingPlans.orderId, order.id))
    .for('update');
  if (
    !plan ||
    !details.customerId ||
    (plan.customerId && plan.customerId !== details.customerId) ||
    (plan.subscriptionId &&
      details.subscriptionId &&
      plan.subscriptionId !== details.subscriptionId)
  )
    throw new CommerceError(409, 'provider_reference_mismatch');
  const [prior] = await tx
    .select({ id: billingEvents.id })
    .from(billingEvents)
    .where(eq(billingEvents.id, event.id));
  if (prior) return;
  await tx
    .update(billingPlans)
    .set({ customerId: details.customerId, subscriptionId: details.subscriptionId })
    .where(eq(billingPlans.orderId, order.id));
  if (details.setupIntentId) {
    if (payment.kind !== 'instalment' || payment.sessionId !== event.sessionId)
      throw new CommerceError(409, 'provider_reference_mismatch');
    const provider = await stripeBilling();
    await providerCall(async () => {
      const setup = await provider.client.setupIntents.retrieve(details.setupIntentId!);
      if (
        setup.status !== 'succeeded' ||
        setup.customer !== details.customerId ||
        typeof setup.payment_method !== 'string'
      )
        throw new CommerceError(409, 'provider_reference_mismatch');
      const metadata = { courses_order_id: order.id };
      const product = await provider.client.products.create(
        { name: payment.title, metadata },
        { idempotencyKey: 'plan-product-' + order.id },
      );
      await provider.client.subscriptionSchedules.create(
        {
          customer: details.customerId,
          start_date: 'now',
          end_behavior: 'cancel',
          default_settings: { default_payment_method: setup.payment_method },
          phases: [
            {
              metadata,
              automatic_tax: payment.taxMode === 'stripe' ? { enabled: true } : undefined,
              duration: { interval: 'month', interval_count: payment.instalments! },
              items: [
                {
                  quantity: 1,
                  price_data: {
                    currency: order.currency.toLowerCase(),
                    tax_behavior: payment.taxMode === 'stripe' ? payment.taxBehavior : undefined,
                    unit_amount:
                      (payment.taxMode === 'stripe'
                        ? (payment.quotedMinor ?? order.amountMinor)
                        : order.amountMinor) * (['ISK', 'UGX'].includes(order.currency) ? 100 : 1),
                    product: product.id,
                    recurring: { interval: 'month' },
                  },
                },
              ],
            },
          ],
        },
        { idempotencyKey: 'plan-schedule-' + order.id },
      );
    });
  }
  let paidSale: Locked | undefined;
  if (details.invoiceId && ['paid', 'disputed', 'refunded'].includes(event.action)) {
    const [existing] = await tx
      .select()
      .from(billingPayments)
      .where(eq(billingPayments.stripeInvoiceId, details.invoiceId));
    if (existing && existing.planOrderId !== order.id)
      throw new CommerceError(409, 'provider_reference_mismatch');
    let sale = root;
    if (existing) sale = await lockedOrder(tx, existing.orderId);
    else if (!details.initial) {
      const [renewal] = await tx
        .insert(orders)
        .values({
          userId: order.userId,
          email: order.email,
          courseId: order.courseId,
          amountMinor: order.amountMinor,
          currency: order.currency,
        })
        .returning();
      const [entry] = await tx
        .insert(billingPayments)
        .values({
          ...payment,
          orderId: renewal.id,
          requestKey: randomUUID(),
          requestHash: details.invoiceId,
          recoveryToken: null,
          recoverySentAt: null,
          recoveredFrom: null,
          sessionId: null,
          checkoutUrl: null,
          paidAt: null,
          intentId: null,
          disputed: false,
          reversedMinor: 0,
          stripeInvoiceId: details.invoiceId,
        })
        .returning();
      sale = { order: renewal, payment: entry };
    } else if (payment.stripeInvoiceId && payment.stripeInvoiceId !== details.invoiceId)
      throw new CommerceError(409, 'provider_reference_mismatch');
    await tx
      .update(billingPayments)
      .set({ stripeInvoiceId: details.invoiceId })
      .where(eq(billingPayments.orderId, sale.order.id));
    await applyPaymentEvent(tx, sale, event, mail);
    if (event.action === 'paid') paidSale = sale;
    if (event.action === 'paid' && !existing && sale.order.status !== 'refunded')
      await tx
        .update(billingPlans)
        .set({
          paidCount: sql`${billingPlans.paidCount}+1`,
          paidThrough: sql`greatest(${billingPlans.paidThrough},${details.paidThrough!.toISOString()}::timestamptz)`,
        })
        .where(eq(billingPlans.orderId, order.id));
  } else {
    await tx.insert(billingEvents).values({
      id: event.id,
      orderId: order.id,
      kind: event.kind,
      status: order.status,
      occurredAt: event.at,
    });
    if (details.ended || (!plan.endedAt && (!plan.stateAt || event.at >= plan.stateAt))) {
      await tx
        .update(billingPlans)
        .set({
          stateAt: event.at,
          endedAt: details.ended ? event.at : undefined,
          cancelAt: details.cancelAt,
        })
        .where(eq(billingPlans.orderId, order.id));
    }
  }
  await syncPlanAccess(tx, await lockedOrder(tx, order.id));
  if (paidSale) await issueInvoice(tx, paidSale, event.at);
}
export async function managePlan(
  orderId: string,
  userId: string,
  locale: InterfaceLocale,
  cancel: boolean,
) {
  const [plan] = await db()
    .select({ plan: billingPlans, mode: billingPayments.testMode })
    .from(billingPlans)
    .innerJoin(orders, eq(orders.id, billingPlans.orderId))
    .innerJoin(billingPayments, eq(billingPayments.orderId, orders.id))
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.userId, userId),
        eq(billingPayments.kind, 'membership'),
      ),
    );
  if (!plan?.plan.subscriptionId || !plan.plan.customerId)
    throw new CommerceError(404, 'order_not_found');
  const provider = await stripeBilling();
  if (provider.testMode !== plan.mode) throw new CommerceError(409, 'wrong_payment_mode');
  const return_url = new URL('/' + locale + '/memberships', bootstrap().APP_URL).href;
  if (cancel) {
    const sub = await providerCall(() =>
      provider.client.subscriptions.update(plan.plan.subscriptionId!, {
        cancel_at_period_end: true,
      }),
    );
    const end = sub.cancel_at ?? sub.items.data[0]?.current_period_end;
    if (!end) throw new CommerceError(502, 'provider_unavailable');
    await db().transaction(async (tx) => {
      const root = await lockedOrder(tx, orderId);
      await tx
        .update(billingPlans)
        .set({ cancelAt: new Date(end * 1000), stateAt: new Date() })
        .where(eq(billingPlans.orderId, orderId));
      await syncPlanAccess(tx, root);
    });
    return { url: null };
  }
  const portal = await providerCall(() =>
    provider.client.billingPortal.sessions.create({
      customer: plan.plan.customerId!,
      return_url,
      locale,
    }),
  );
  return { url: portal.url };
}
export async function overrideInstalment(orderId: string, keepAccess: boolean, actorId: string) {
  await db().transaction(async (tx) => {
    const row = await lockedOrder(tx, orderId);
    if (row.payment.kind !== 'instalment' || !row.payment.planOrderId)
      throw new CommerceError(409, 'offer_unavailable');
    const root = await lockedOrder(tx, row.payment.planOrderId);
    await tx
      .update(billingPlans)
      .set({ keepAccess })
      .where(eq(billingPlans.orderId, root.order.id));
    const action = keepAccess ? 'instalment.override' : 'instalment.restore';
    await tx.insert(billingEvents).values({
      id: randomUUID(),
      orderId: root.order.id,
      kind: action,
      status: root.order.status,
      occurredAt: new Date(),
    });
    await tx.insert(auditLog).values({ actorId, action, subject: root.order.id });
    await syncPlanAccess(tx, root);
  });
}

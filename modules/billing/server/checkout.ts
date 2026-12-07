import { isLocale } from '../../../platform/i18n/locales';
import { createHash } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from '@hono/zod-openapi';
import { db, type Transaction } from '../../../platform/db';
import { courses, orders } from '../../../platform/db/schema';
import { enqueue } from '../../../platform/jobs';
import { seal, unseal } from '../../../platform/settings/crypto';
import { growContact } from './grow';
import { getSetting } from '../../../platform/settings';
import { codeSchema, discount, reserve, settleCoupon } from '../../coupons';
import { CommerceError, localeSchema } from '../../orders';
import { billingEvents, billingOrderCourses, billingPayments, billingPlans } from '../db/schema';
import { attributedAffiliate } from './affiliates';
import { recoveredSource } from './recovery';
import { quoteTax, externalTax } from './tax';
import { listOffers } from './offers';
import { buyerAccounts, courseAccess, guestPolicy } from './peers';
import { coursePrice } from './prices';
import { lockedOrder, pay } from './fulfilment';
import { paymentProvider, providerCall } from './provider';
export const checkoutInput = z.object({
  courseId: z.uuid(),
  requestKey: z.uuid(),
  offerId: z.uuid().optional(),
  growContact: growContact.optional(),
  recoveryConsent: z.boolean().optional(),
  provider: z.enum(['stripe', 'grow']).optional(),
  address: z
    .object({
      country: z.string().regex(/^[A-Z]{2}$/),
      postal_code: z.string().trim().min(1).max(24),
      line1: z.string().trim().min(1).max(180),
      city: z.string().trim().min(1).max(100),
      state: z.string().trim().max(100).optional(),
    })
    .optional(),
  locale: localeSchema,
  email: z.email().max(254).optional(),
  coupon: codeSchema.optional(),
});
async function cancelStart(tx: Transaction, id: string, reason: string) {
  await tx.update(orders).set({ status: 'cancelled' }).where(eq(orders.id, id));
  await settleCoupon(tx, id, 'released');
  await tx.insert(billingEvents).values({
    id: 'cancel:' + id,
    orderId: id,
    kind: reason,
    status: 'cancelled',
    occurredAt: new Date(),
  });
  return { orderId: id, status: 'cancelled' as const, checkoutUrl: null };
}
async function releaseUnopened(tx: Transaction, coupon: string) {
  // No URL was delivered. The originally scheduled Stripe session cannot still be open.
  const stale = await tx
    .select({ id: orders.id })
    .from(orders)
    .innerJoin(billingPayments, eq(billingPayments.orderId, orders.id))
    .where(
      and(
        eq(billingPayments.couponCode, coupon),
        eq(orders.status, 'pending'),
        isNull(billingPayments.sessionId),
        sql`${orders.createdAt}<now()-interval '1 hour'`,
      ),
    )
    .for('update', { skipLocked: true });
  for (const row of stale) await cancelStart(tx, row.id, 'checkout.unopened_expired');
}
type Identity = { id: string; email: string };
export async function startCheckout(
  input: z.infer<typeof checkoutInput>,
  actor: Identity | null,
  freeOnly: boolean,
  tracking: { affiliate?: string; recovery?: string } = {},
) {
  const email = (actor?.email ?? input.email)?.trim().toLowerCase();
  if (!email) throw new CommerceError(actor ? 400 : 401, 'identity_required');
  const hash = createHash('sha256')
    .update(
      JSON.stringify([
        actor?.id ?? null,
        email,
        input.courseId,
        input.locale,
        input.coupon ?? null,
        freeOnly,
        ...(input.provider === 'grow'
          ? ['grow', input.address ?? null, input.growContact ?? null]
          : []),
        ...(input.recoveryConsent ? [true] : []),
        ...(input.offerId ? [input.offerId] : []),
      ]),
    )
    .digest('hex');
  const [smtp, defaultCurrency] = await Promise.all([
    getSetting('email.smtp'),
    getSetting('site.currency'),
  ]);
  const policy = actor ? 'allowed' : await guestPolicy();
  const id = await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${input.requestKey},0))`);
    const [previous] = await tx
      .select()
      .from(billingPayments)
      .where(eq(billingPayments.requestKey, input.requestKey));
    if (previous) {
      if (previous.requestHash !== hash) throw new CommerceError(409, 'request_key_conflict');
      return previous.orderId;
    }
    const [offer] = input.offerId ? await listOffers(false, tx, input.offerId) : [];
    if (
      input.offerId &&
      (!offer || offer.courses[0].id !== input.courseId || freeOnly || input.coupon)
    )
      throw new CommerceError(409, 'offer_unavailable');
    if (offer && offer.kind !== 'bundle' && !actor)
      throw new CommerceError(401, 'sign_in_required');
    if (actor && offer && offer.kind !== 'bundle') {
      // Browser tabs can submit different request keys for the same recurring obligation.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${actor.id + ':' + offer.id},2))`,
      );
      const [current] = await tx
        .select({ id: orders.id, status: orders.status, hash: billingPayments.requestHash })
        .from(billingPlans)
        .innerJoin(orders, eq(orders.id, billingPlans.orderId))
        .innerJoin(billingPayments, eq(billingPayments.orderId, orders.id))
        .where(
          and(
            eq(orders.userId, actor.id),
            eq(billingPayments.offerId, offer.id),
            sql`((${orders.status}='paid' and
            ((${billingPlans.endedAt} is null and (${billingPlans.cancelAt} is null or ${billingPlans.cancelAt}>now()))
              or ${billingPlans.keepAccess} or ${billingPlans.paidCount}>=${billingPayments.instalments}))
            or (${orders.status}='pending' and ${billingPlans.endedAt} is null and
              (${billingPlans.subscriptionId} is not null or ${orders.createdAt}>now()-interval '1 hour')))`,
          ),
        )
        .limit(1);
      if (current) {
        if (current.status === 'pending' && current.hash === hash) return current.id;
        throw new CommerceError(409, 'plan_already_started');
      }
    }
    const price = offer ?? (await coursePrice(input.courseId, false, tx, defaultCurrency));
    if (freeOnly && price.amountMinor !== 0) throw new CommerceError(409, 'course_not_free');
    if (actor && !offer) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${actor.id + ':' + input.courseId},1))`,
      );
      if (await (await courseAccess()).hasCourseAccess(actor.id, input.courseId, tx))
        throw new CommerceError(409, 'already_enrolled');
    }
    if (input.coupon) await releaseUnopened(tx, input.coupon);
    const reduction = input.coupon
      ? await discount(tx, input.coupon, input.courseId, price.currency, price.amountMinor)
      : 0;
    const config = await getSetting('billing.selling', tx);
    const quotedMinor = price.amountMinor - reduction;
    const method =
      input.provider ??
      (quotedMinor &&
      (!offer || offer.kind === 'bundle') &&
      !(await getSetting('payments.stripe', tx)) &&
      (await getSetting('billing.grow', tx))
        ? 'grow'
        : 'stripe');
    if (method !== 'stripe' && offer && offer.kind !== 'bundle')
      throw new CommerceError(409, 'offer_unavailable');
    if (method === 'grow' && (price.currency !== 'ILS' || !input.growContact))
      throw new CommerceError(400, 'grow_contact_required');
    const { taxMinor, totalMinor: amountMinor } =
      quotedMinor && method === 'grow' && config.taxMode === 'stripe'
        ? await externalTax(quotedMinor, price.currency, input.requestKey, config, input.address)
        : quoteTax(quotedMinor, config);
    if (!amountMinor && !actor) throw new CommerceError(401, 'unauthenticated');
    if (!actor && !smtp) throw new CommerceError(503, 'guest_email_unavailable');
    if (!actor) {
      if (policy === 'invitation') throw new CommerceError(401, 'sign_in_required');
      await Promise.all([courseAccess(), buyerAccounts()]);
    }
    const provider = amountMinor ? await paymentProvider(method) : null;
    const [order] = await tx
      .insert(orders)
      .values({
        email,
        userId: actor?.id,
        courseId: input.courseId,
        currency: price.currency,
        amountMinor,
      })
      .returning();
    const affiliateId = config.affiliateEnabled
      ? await attributedAffiliate(tx, tracking.affiliate, email)
      : null;
    const recoveryToken =
      config.recoveryEnabled &&
      input.email?.trim().toLowerCase() === email &&
      input.recoveryConsent &&
      amountMinor > 0
        ? crypto.randomUUID()
        : null;
    const recoveredFrom = await recoveredSource(
      tx,
      tracking.recovery,
      email,
      order.courseId,
      input.offerId,
    );
    const [payment] = await tx
      .insert(billingPayments)
      .values({
        orderId: order.id,
        requestKey: input.requestKey,
        requestHash: hash,
        title: price.title,
        locale: input.locale,
        testMode: provider?.testMode ?? null,
        originalMinor: price.amountMinor,
        quotedMinor,
        taxMinor,
        taxMode: config.taxMode,
        taxBehavior: config.taxBehavior,
        couponCode: input.coupon,
        provider: method,
        growContact: method === 'grow' ? seal('grow-contact:' + order.id, input.growContact) : null,
        offerId: offer?.id,
        affiliateId,
        commissionBps: config.commissionBps,
        recoveryToken,
        recoveredFrom,
        kind: offer?.kind,
        planOrderId: offer && offer.kind !== 'bundle' ? order.id : null,
        interval: offer?.interval,
        instalments: offer?.instalments,
        allCourses: offer?.allCourses,
      })
      .returning();
    if (recoveryToken)
      await enqueue(
        tx,
        'billing.recovery',
        { orderId: order.id },
        new Date(order.createdAt.getTime() + 2 * 3600000),
      );
    if (payment.planOrderId) await tx.insert(billingPlans).values({ orderId: order.id });
    if (offer)
      await tx
        .insert(billingOrderCourses)
        .values(offer.courses.map((c) => ({ orderId: order.id, courseId: c.id })));
    if (input.coupon) await reserve(tx, input.coupon, order.id);
    if (!amountMinor) await pay(tx, { order, payment }, order.createdAt, !!smtp);
    else await enqueue(tx, 'billing.checkout', { orderId: order.id });
    await tx.insert(billingEvents).values({
      id: 'create:' + order.id,
      orderId: order.id,
      kind: amountMinor ? 'checkout.created' : 'enrolment.free',
      status: amountMinor ? 'pending' : 'paid',
      occurredAt: order.createdAt,
    });
    return order.id;
  });
  return openSession(id);
}
export async function openSession(id: string) {
  return db().transaction(async (tx) => {
    const { order, payment } = await lockedOrder(tx, id);
    if (order.status !== 'pending' || payment.checkoutUrl)
      return {
        orderId: id,
        status: payment.disputed ? ('disputed' as const) : order.status,
        checkoutUrl: order.status === 'pending' ? payment.checkoutUrl : null,
      };
    if (!payment.sessionId && Date.now() - order.createdAt.getTime() >= 3600000)
      return cancelStart(tx, id, 'checkout.unopened_expired');
    const provider = await paymentProvider(payment.provider);
    if (provider.testMode !== payment.testMode) throw new CommerceError(409, 'wrong_payment_mode');
    const result = await providerCall(() =>
      provider.checkout({
        orderId: id,
        growContact: payment.growContact
          ? growContact.parse(unseal('grow-contact:' + id, payment.growContact))
          : undefined,
        kind: payment.kind,
        interval: payment.interval,
        instalments: payment.instalments,
        email: order.email,
        title: payment.title,
        amountMinor:
          payment.taxMode === 'stripe' && payment.provider === 'stripe'
            ? (payment.quotedMinor ?? order.amountMinor)
            : order.amountMinor,
        taxMode: payment.taxMode,
        taxBehavior: payment.taxBehavior,
        currency: order.currency,
        createdAt: order.createdAt,
        locale: isLocale(payment.locale) ? payment.locale : 'en',
      }),
    ).catch((error) => {
      if (error instanceof CommerceError && error.code === 'checkout_rejected') return null;
      throw error;
    });
    if (!result) return cancelStart(tx, id, 'checkout.rejected');
    await tx
      .update(billingPayments)
      .set({
        sessionId: result.id,
        checkoutUrl: result.url,
        growContact: null,
        growProcessToken: result.processToken
          ? seal('grow-process:' + id, result.processToken)
          : null,
      })
      .where(eq(billingPayments.orderId, id));
    return { orderId: id, status: order.status, checkoutUrl: result.url };
  });
}
/**
 * The order's state for the request key's holder, the order's account, or (while the order is
 * not linked yet) a signed-in account with the purchase's email, who can then claim it.
 */
export async function checkoutStatus(
  orderId: string,
  user: { id: string; email: string } | undefined,
  key?: string,
) {
  const [row] = await db()
    .select({
      status: orders.status,
      disputed: billingPayments.disputed,
      userId: orders.userId,
      requestKey: billingPayments.requestKey,
      email: orders.email,
      courseId: orders.courseId,
      slug: courses.slug,
      title: billingPayments.title,
      amountMinor: orders.amountMinor,
      currency: orders.currency,
      kind: billingPayments.kind,
      taxMinor: billingPayments.taxMinor,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(billingPayments, eq(orders.id, billingPayments.orderId))
    .innerJoin(courses, eq(courses.id, orders.courseId))
    .where(eq(orders.id, orderId));
  const allowed =
    row &&
    (row.requestKey === key ||
      (user &&
        (row.userId === user.id ||
          (!row.userId && row.email === user.email.trim().toLowerCase()))));
  if (!row || !allowed) throw new CommerceError(404, 'order_not_found');
  return {
    orderId,
    status: row.disputed ? ('disputed' as const) : row.status,
    claimable: !row.userId,
    course: { id: row.courseId, slug: row.slug, title: row.title },
    amountMinor: row.amountMinor,
    kind: row.kind,
    currency: row.currency,
    taxMinor: row.taxMinor,
    netMinor: row.amountMinor - row.taxMinor,
    orderedAt: row.createdAt.toISOString(),
  };
}

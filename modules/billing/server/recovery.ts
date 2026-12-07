import { isLocale } from '../../../platform/i18n/locales';
import { and, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses, orders } from '../../../platform/db/schema';
import { sendRenderedEmail } from '../../../platform/email';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { getSetting } from '../../../platform/settings';
import { billingPayments, billingRecoveryOptouts } from '../db/schema';
import { renderBillingMail } from '../emails';
import { lockedOrder } from './fulfilment';

async function recoveryOrder(token: string, reader: Transaction | ReturnType<typeof db> = db()) {
  const [row] = await reader
    .select({ order: orders, payment: billingPayments, slug: courses.slug })
    .from(billingPayments)
    .innerJoin(orders, eq(orders.id, billingPayments.orderId))
    .innerJoin(courses, eq(courses.id, orders.courseId))
    .where(eq(billingPayments.recoveryToken, token));
  return row;
}
export async function sendRecovery(orderId: string) {
  const mail = await db().transaction(async (tx) => {
    const { order, payment } = await lockedOrder(tx, orderId);
    if (
      !payment.recoveryToken ||
      payment.recoverySentAt ||
      payment.paidAt ||
      !['pending', 'cancelled'].includes(order.status) ||
      !(await getSetting('billing.selling', tx)).recoveryEnabled ||
      !(await getSetting('email.smtp', tx))
    )
      return;
    if (
      (
        await tx
          .select()
          .from(billingRecoveryOptouts)
          .where(eq(billingRecoveryOptouts.email, order.email))
      ).length
    )
      return;
    const alreadyBought = await tx
      .select({ id: orders.id })
      .from(orders)
      .innerJoin(billingPayments, eq(orders.id, billingPayments.orderId))
      .where(
        and(
          eq(orders.email, order.email),
          eq(orders.courseId, order.courseId),
          inArray(orders.status, ['paid', 'refunded']),
          ne(orders.id, order.id),
          sql`${billingPayments.offerId} is not distinct from ${payment.offerId}::uuid`,
          gte(orders.createdAt, order.createdAt),
        ),
      )
      .limit(1);
    if (alreadyBought.length) return;
    const locale = isLocale(payment.locale) ? payment.locale : 'en';
    const url = new URL('/api/billing/recovery/' + payment.recoveryToken, bootstrap().APP_URL).href;
    const unsub = new URL('/' + locale + '/recovery/' + payment.recoveryToken, bootstrap().APP_URL)
      .href;
    // Commit the single send attempt before handing it to SMTP, including ambiguous disconnects.
    await tx
      .update(billingPayments)
      .set({ recoverySentAt: new Date() })
      .where(eq(billingPayments.orderId, order.id));
    return renderBillingMail({
      template: 'recovery',
      locale,
      to: order.email,
      title: payment.title,
      claimUrl: url,
      unsubscribeUrl: unsub,
    });
  });
  if (mail) await sendRenderedEmail(mail);
}
export async function unsubscribeRecovery(token: string) {
  const row = await recoveryOrder(token);
  if (row)
    await db()
      .insert(billingRecoveryOptouts)
      .values({ email: row.order.email })
      .onConflictDoNothing();
}
export async function recoveryLink(token: string) {
  const row = await recoveryOrder(token);
  if (!row?.payment.recoverySentAt) return null;
  return (
    '/' +
    (isLocale(row.payment.locale) ? row.payment.locale : 'en') +
    (row.payment.offerId ? '/offers' : '/courses/' + encodeURIComponent(row.slug))
  );
}
export async function recoveredSource(
  tx: Transaction,
  token: string | undefined,
  email: string,
  courseId: string,
  offerId?: string,
) {
  if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(token))
    return null;
  const row = await recoveryOrder(token, tx);
  return row?.payment.recoverySentAt &&
    row.order.email === email &&
    row.order.courseId === courseId &&
    row.payment.offerId === (offerId ?? null) &&
    ['cancelled', 'pending'].includes(row.order.status)
    ? row.order.id
    : null;
}

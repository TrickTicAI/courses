import { isLocale } from '../../../platform/i18n/locales';
import { and, eq, asc, sql } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses, orders } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { CommerceError } from '../../orders';
import { billingDocuments, billingDocumentNumbers, billingPayments } from '../db/schema';
type Source = {
  order: Pick<typeof orders.$inferSelect, 'id' | 'email' | 'currency' | 'amountMinor'>;
  payment: Pick<typeof billingPayments.$inferSelect, 'locale' | 'title' | 'taxMinor'>;
};
async function nextNumber(tx: Transaction) {
  const [row] = await tx
    .insert(billingDocumentNumbers)
    .values({ series: 'sales', last: 1 })
    .onConflictDoUpdate({
      target: billingDocumentNumbers.series,
      set: { last: sql`${billingDocumentNumbers.last}+1` },
    })
    .returning();
  return row.last;
}
/** Caller holds the order lock. The number allocation rolls back with the document. */
export async function issueInvoice(tx: Transaction, { order, payment }: Source, at: Date) {
  const [existing] = await tx
    .select()
    .from(billingDocuments)
    .where(and(eq(billingDocuments.orderId, order.id), eq(billingDocuments.kind, 'invoice')));
  if (existing) return existing;
  const config = await getSetting('billing.selling', tx);
  const sellerName = config.sellerName || (await getSetting('site.name', tx));
  const [invoice] = await tx
    .insert(billingDocuments)
    .values({
      number: await nextNumber(tx),
      orderId: order.id,
      kind: 'invoice',
      issuedAt: at,
      sellerName,
      sellerAddress: config.sellerAddress,
      sellerTaxId: config.sellerTaxId,
      buyer: order.email,
      title: payment.title,
      locale: isLocale(payment.locale) ? payment.locale : 'en',
      currency: order.currency,
      totalMinor: order.amountMinor,
      netMinor: order.amountMinor - payment.taxMinor,
      taxMinor: payment.taxMinor,
    })
    .returning();
  return invoice;
}
export async function issueCredit(
  tx: Transaction,
  row: Source,
  at: Date,
  previous: number,
  reversed: number,
) {
  if (reversed <= previous) return;
  const invoice = await issueInvoice(tx, row, at);
  const cumulativeTax = (amount: number) =>
    invoice.totalMinor ? Math.round((invoice.taxMinor * amount) / invoice.totalMinor) : 0;
  const taxMinor = cumulativeTax(reversed) - cumulativeTax(previous),
    totalMinor = reversed - previous;
  await tx.insert(billingDocuments).values({
    ...invoice,
    kind: 'credit',
    invoiceNumber: invoice.number,
    number: await nextNumber(tx),
    issuedAt: at,
    creditedThrough: reversed,
    netMinor: totalMinor - taxMinor,
    taxMinor,
    totalMinor,
  });
}
export async function orderDocuments(
  id: string,
  who: { id: string; role?: string | null } | null,
  key?: string,
) {
  return db().transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
    const [payment] = await tx
      .select()
      .from(billingPayments)
      .where(eq(billingPayments.orderId, id));
    const owns =
      !!who && (order?.userId === who.id || who.role === 'admin' || who.role === 'owner');
    if (
      !order ||
      (!owns && !(key && key === payment?.requestKey)) ||
      !['paid', 'refunded'].includes(order.status)
    )
      throw new CommerceError(404, 'order_not_found');
    const existing = await tx
      .select()
      .from(billingDocuments)
      .where(eq(billingDocuments.orderId, id))
      .orderBy(asc(billingDocuments.number));
    if (existing.length) return existing;
    // Historic orders predate the document ledger. Allocate once under the same lock.
    const [course] = await tx
      .select({ title: courses.title })
      .from(courses)
      .where(eq(courses.id, order.courseId));
    const source = {
      order,
      payment: payment ?? {
        title: course.title,
        locale: await getSetting('site.locale', tx),
        taxMinor: 0,
      },
    };
    await issueInvoice(tx, source, payment?.paidAt ?? order.createdAt);
    if (order.status === 'refunded')
      await issueCredit(
        tx,
        source,
        payment?.paidAt ?? order.createdAt,
        0,
        payment?.reversedMinor ?? order.amountMinor,
      );
    return tx
      .select()
      .from(billingDocuments)
      .where(eq(billingDocuments.orderId, id))
      .orderBy(asc(billingDocuments.number));
  });
}

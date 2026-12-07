import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, eq, sql, sum } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { getSetting } from '../../../platform/settings';
import { CommerceError } from '../../orders';
import {
  billingAffiliates,
  billingCommissions,
  billingPayouts,
  billingPayments,
} from '../db/schema';

export async function joinAffiliates(userId: string) {
  if (!(await getSetting('billing.selling')).affiliateEnabled)
    throw new CommerceError(409, 'offer_unavailable');
  await db().insert(billingAffiliates).values({ userId }).onConflictDoNothing();
}
function signature(value: string) {
  return createHmac('sha256', bootstrap().SECRET_KEY)
    .update('affiliate:' + value)
    .digest('hex');
}
export async function referralVisit(code: string, now = new Date()) {
  const config = await getSetting('billing.selling');
  const [affiliate] = await db()
    .select()
    .from(billingAffiliates)
    .where(eq(billingAffiliates.code, code));
  if (!config.affiliateEnabled || !affiliate) return null;
  const maxAge = config.affiliateDays * 86400;
  const value = code + '.' + (Math.floor(now.getTime() / 1000) + maxAge);
  return { value: value + '.' + signature(value), maxAge };
}
export async function attributedAffiliate(
  tx: Transaction,
  cookie: string | undefined,
  buyerEmail: string,
) {
  if (!cookie) return null;
  const match = /^([a-f0-9-]{36})\.(\d{1,12})\.([a-f0-9]{64})$/.exec(cookie);
  if (
    !match ||
    Number(match[2]) * 1000 <= Date.now() ||
    !timingSafeEqual(Buffer.from(match[3]), Buffer.from(signature(match[1] + '.' + match[2])))
  )
    return null;
  const [who] = await tx
    .select({ id: user.id, email: user.email })
    .from(billingAffiliates)
    .innerJoin(user, eq(user.id, billingAffiliates.userId))
    .where(eq(billingAffiliates.code, match[1]));
  return who && who.email.toLowerCase() !== buyerEmail ? who.id : null;
}
export async function settleCommission(
  tx: Transaction,
  payment: typeof billingPayments.$inferSelect,
  total: number,
  reversed: number,
  currency: string,
) {
  if (!payment.affiliateId) return;
  const net = total - payment.taxMinor;
  const earnedMinor = Math.round((net * payment.commissionBps) / 10000);
  const remainingNet = total ? net - Math.round((net * reversed) / total) : 0;
  const amountMinor = Math.round((remainingNet * payment.commissionBps) / 10000);
  await tx
    .insert(billingCommissions)
    .values({
      orderId: payment.orderId,
      affiliateId: payment.affiliateId,
      earnedMinor,
      amountMinor,
      currency,
    })
    .onConflictDoUpdate({ target: billingCommissions.orderId, set: { amountMinor } });
}
export async function affiliateResults(
  userId: string,
  reader: Transaction | ReturnType<typeof db> = db(),
) {
  const [profile] = await reader
    .select()
    .from(billingAffiliates)
    .where(eq(billingAffiliates.userId, userId));
  if (!profile) return null;
  const [sales, payouts] = await Promise.all([
    reader
      .select({
        currency: billingCommissions.currency,
        amount: sum(billingCommissions.amountMinor),
        sales: sql<number>`count(*) filter(where ${billingCommissions.amountMinor}>0)`.mapWith(
          Number,
        ),
      })
      .from(billingCommissions)
      .where(eq(billingCommissions.affiliateId, userId))
      .groupBy(billingCommissions.currency),
    reader
      .select({ currency: billingPayouts.currency, paid: sum(billingPayouts.amountMinor) })
      .from(billingPayouts)
      .where(eq(billingPayouts.affiliateId, userId))
      .groupBy(billingPayouts.currency),
  ]);
  return {
    ...profile,
    totals: sales.map((s) => ({
      currency: s.currency,
      earned: Number(s.amount),
      sales: s.sales,
      paid: Number(payouts.find((p) => p.currency === s.currency)?.paid ?? 0),
    })),
  };
}
export async function recordPayout(
  actorId: string,
  affiliateId: string,
  currency: string,
  amountMinor: number,
  reference: string,
) {
  return db().transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(billingAffiliates)
      .where(eq(billingAffiliates.userId, affiliateId))
      .for('update');
    if (!profile) throw new CommerceError(404, 'learner_not_found');
    const [prior] = await tx
      .select()
      .from(billingPayouts)
      .where(
        and(eq(billingPayouts.affiliateId, affiliateId), eq(billingPayouts.reference, reference)),
      );
    if (prior) {
      if (prior.amountMinor !== amountMinor || prior.currency !== currency)
        throw new CommerceError(409, 'request_key_conflict');
      return prior.id;
    }
    const balance = (await affiliateResults(affiliateId, tx))!.totals.find(
      (b) => b.currency === currency,
    );
    if (!balance || amountMinor <= 0 || balance.earned - balance.paid < amountMinor)
      throw new CommerceError(409, 'invalid_amount');
    const [row] = await tx
      .insert(billingPayouts)
      .values({ actorId, affiliateId, currency, amountMinor, reference })
      .returning();
    return row.id;
  });
}

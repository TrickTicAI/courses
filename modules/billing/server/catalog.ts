import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses, user } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { discount } from '../../coupons';
import { billingManualGrants, billingPrices } from '../db/schema';
import { quoteTax } from './tax';
import { guestPolicy } from './peers';
import { coursePrice } from './prices';

/** Every course with its price, drafts included, for the owner's price list. Read-only on the spine. */
export async function listCoursePrices() {
  const [rows, currency, keys, grow] = await Promise.all([
    db()
      .select({
        courseId: courses.id,
        title: courses.title,
        status: courses.status,
        amountMinor: billingPrices.amountMinor,
        currency: billingPrices.currency,
      })
      .from(courses)
      .leftJoin(billingPrices, eq(courses.id, billingPrices.courseId))
      .orderBy(asc(courses.title), asc(courses.id)),
    getSetting('site.currency'),
    getSetting('payments.stripe'),
    getSetting('billing.grow'),
  ]);
  return {
    paymentsConnected: !!keys || !!grow,
    defaultCurrency: currency,
    items: rows.map((row) => ({
      ...row,
      amountMinor: row.amountMinor ?? 0,
      currency: row.currency ?? currency,
    })),
  };
}

/** Each course's cover picture, for the owner's pages that show courses by their own cover. */
export async function courseCovers() {
  const rows = await db().select({ id: courses.id, coverId: courses.coverId }).from(courses);
  return Object.fromEntries(rows.map((row) => [row.id, row.coverId ? '/api/courses/media/' + row.coverId : null])) as Record<
    string,
    string | null
  >;
}

/** Active manual grants with the learner and course, newest expiry last. */
export async function listManualGrants() {
  const rows = await db()
    .select({
      courseId: billingManualGrants.courseId,
      title: courses.title,
      userId: billingManualGrants.userId,
      name: user.name,
      email: user.email,
      expiresAt: billingManualGrants.expiresAt,
    })
    .from(billingManualGrants)
    .innerJoin(courses, eq(courses.id, billingManualGrants.courseId))
    .innerJoin(user, eq(user.id, billingManualGrants.userId))
    .where(and(eq(billingManualGrants.active, true)))
    .orderBy(asc(user.email), asc(courses.title));
  return rows.map((row) => ({ ...row, expiresAt: row.expiresAt?.toISOString() ?? null }));
}

/** The public offer for a published course, optionally with a coupon preview (no capacity is reserved). */
export async function courseOffer(courseId: string, coupon?: string) {
  const price = await coursePrice(courseId);
  const [keys, smtp, policy, reduction, grow] = await Promise.all([
    getSetting('payments.stripe'),
    getSetting('email.smtp'),
    guestPolicy(),
    coupon
      ? db().transaction((tx) =>
          discount(tx, coupon, price.courseId, price.currency, price.amountMinor),
        )
      : 0,
    getSetting('billing.grow'),
  ]);
  const config = await getSetting('billing.selling');
  const tax = quoteTax(price.amountMinor - reduction, config);
  const amountMinor = tax.totalMinor;
  const supportsGrow = !!grow && price.currency === 'ILS';
  return {
    ...price,
    amountMinor,
    originalMinor: quoteTax(price.amountMinor, config).totalMinor,
    netMinor: tax.netMinor,
    taxMinor: tax.taxMinor,
    automaticTax: config.taxMode === 'stripe',
    discountMinor: quoteTax(price.amountMinor, config).totalMinor - amountMinor,
    recoveryEnabled: config.recoveryEnabled,
    providerModes: { grow: grow?.sandbox },
    providers: [...(keys ? ['stripe' as const] : []), ...(supportsGrow ? ['grow' as const] : [])],
    available: amountMinor === 0 || !!keys || supportsGrow,
    guestCheckout: (!!keys || supportsGrow) && amountMinor > 0 && !!smtp && policy === 'allowed',
    testMode: keys ? keys.secretKey.includes('_test_') : (grow?.sandbox ?? null),
  };
}

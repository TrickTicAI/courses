import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { z } from '@hono/zod-openapi';
import { db, type Transaction } from '../../../platform/db';
import { courses, orders } from '../../../platform/db/schema';
import { CommerceError, currencySchema, majorAmount, minorUnits } from '../../orders';
import { billingOffers, billingOfferCourses, billingOrderCourses, billingPayments, offerKinds } from '../db/schema';

export const offerInput = z.object({
  title: z.string().trim().min(1).max(180),
  kind: z.enum(offerKinds),
  amount: majorAmount,
  currency: currencySchema,
  courseIds: z.array(z.uuid()).max(200),
  allCourses: z.boolean().default(false),
  interval: z.enum(['month', 'year']).optional(),
  instalments: z.int().min(2).max(60).optional(),
});
export async function createOffer(input: z.infer<typeof offerInput>) {
  const courseIds = [...new Set(input.courseIds)].sort();
  const amountMinor = minorUnits(input.amount, input.currency);
  if (
    !amountMinor ||
    (input.allCourses && (input.kind !== 'membership' || courseIds.length)) ||
    (!input.allCourses && !courseIds.length) ||
    (input.kind === 'bundle' && courseIds.length < 2) ||
    (input.kind === 'instalment' && courseIds.length !== 1) ||
    Boolean(input.interval) !== (input.kind === 'membership') ||
    Boolean(input.instalments) !== (input.kind === 'instalment')
  )
    throw new CommerceError(400, 'invalid_input');
  return db().transaction(async (tx) => {
    if (courseIds.length) {
      const rows = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(and(inArray(courses.id, courseIds), eq(courses.status, 'published')))
        .for('share');
      if (rows.length !== courseIds.length) throw new CommerceError(404, 'course_not_found');
    }
    const [offer] = await tx
      .insert(billingOffers)
      .values({
        title: input.title,
        kind: input.kind,
        amountMinor,
        currency: input.currency,
        interval: input.interval,
        instalments: input.instalments,
        allCourses: input.allCourses,
      })
      .returning({ id: billingOffers.id });
    if (courseIds.length)
      await tx
        .insert(billingOfferCourses)
        .values(courseIds.map((courseId) => ({ offerId: offer.id, courseId })));
    return offer;
  });
}
export async function listOffers(
  admin = false,
  reader: Transaction | ReturnType<typeof db> = db(),
  id?: string,
) {
  const offers = await reader
    .select()
    .from(billingOffers)
    .where(
      and(
        admin ? undefined : eq(billingOffers.published, true),
        id ? eq(billingOffers.id, id) : undefined,
      ),
    )
    .orderBy(asc(billingOffers.title), asc(billingOffers.id));
  if (!offers.length) return [];
  const links = await reader
    .select({
      offerId: billingOfferCourses.offerId,
      id: courses.id,
      title: courses.title,
      status: courses.status,
    })
    .from(billingOfferCourses)
    .innerJoin(courses, eq(courses.id, billingOfferCourses.courseId))
    .where(
      inArray(
        billingOfferCourses.offerId,
        offers.map((offer) => offer.id),
      ),
    )
    .orderBy(asc(courses.id));
  const catalog = offers.some((offer) => offer.allCourses)
    ? await reader
        .select({ id: courses.id, title: courses.title, status: courses.status })
        .from(courses)
        .where(eq(courses.status, 'published'))
        .orderBy(asc(courses.id))
    : [];
  return offers.flatMap((offer) => {
    const items = offer.allCourses ? catalog : links.filter((link) => link.offerId === offer.id);
    if (!admin && (!items.length || items.some((item) => item.status !== 'published'))) return [];
    return [{ ...offer, courses: items.map(({ id, title }) => ({ id, title })) }];
  });
}
export async function orderCourseIds(tx: Transaction, orderId: string, fallback: string) {
  const rows = await tx
    .select({ id: billingOrderCourses.courseId })
    .from(billingOrderCourses)
    .where(eq(billingOrderCourses.orderId, orderId))
    .orderBy(asc(billingOrderCourses.courseId));
  return rows.length ? rows.map((row) => row.id) : [fallback];
}
/** How many paid orders each offer has brought in, and their total per currency. Read-only, for the owner's offers page. */
export async function offerSales() {
  const rows = await db()
    .select({
      offerId: billingPayments.offerId,
      currency: orders.currency,
      sold: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${orders.amountMinor} - ${billingPayments.reversedMinor}),0)::float8`,
    })
    .from(billingPayments)
    .innerJoin(orders, eq(orders.id, billingPayments.orderId))
    .where(and(isNotNull(billingPayments.offerId), inArray(orders.status, ['paid', 'refunded'])))
    .groupBy(billingPayments.offerId, orders.currency);
  return rows;
}

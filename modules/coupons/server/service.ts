import { and, count, eq, ilike, inArray, sql, desc } from 'drizzle-orm';
import { z } from '@hono/zod-openapi';
import { db, type Transaction } from '../../../platform/db';
import { courses } from '../../../platform/db/schema';
import {
  CommerceError,
  currencySchema,
  majorAmount,
  minorUnits,
  validatePeriod,
} from '../../orders';
import { coupons, reservations } from '../db/schema';

export const codeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,40}$/)
  .transform((s) => s.toUpperCase());
const restrictions = z.object({
  code: codeSchema,
  courseId: z.uuid().optional(),
  startsAt: z.iso.datetime({ offset: true }).optional(),
  endsAt: z.iso.datetime({ offset: true }).optional(),
  maxUses: z.int().positive().max(2147483647).optional(),
});
export const couponInput = z.discriminatedUnion('kind', [
  restrictions.extend({ kind: z.literal('percent'), percent: z.int().min(1).max(100) }),
  restrictions.extend({ kind: z.literal('fixed'), amount: majorAmount, currency: currencySchema }),
]);
export async function createCoupon(input: z.infer<typeof couponInput>) {
  validatePeriod(input.startsAt, input.endsAt);
  const value = input.kind === 'percent' ? input.percent : minorUnits(input.amount, input.currency);
  if (!value) throw new CommerceError(400, 'invalid_amount');
  if (
    input.courseId &&
    !(await db().select({ id: courses.id }).from(courses).where(eq(courses.id, input.courseId)))
      .length
  )
    throw new CommerceError(404, 'course_not_found');
  const rows = await db()
    .insert(coupons)
    .values({
      code: input.code,
      courseId: input.courseId,
      kind: input.kind,
      value,
      currency: input.kind === 'fixed' ? input.currency : null,
      startsAt: input.startsAt ? new Date(input.startsAt) : null,
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      maxUses: input.maxUses,
    })
    .onConflictDoNothing()
    .returning();
  if (!rows.length) throw new CommerceError(409, 'coupon_exists');
}
export type CouponView = 'active' | 'scheduled' | 'ended';
/** A coupon's state as SQL: ended (expired or used up), scheduled (starts later) or active. */
const usedCount = sql`(select count(*) from ${reservations} r where r.code=${coupons.code} and r.state='used')`;
function viewWhere(view: CouponView | undefined, query: string | undefined) {
  const ended = sql`coalesce(${coupons.endsAt} <= now() or (${coupons.maxUses} is not null and ${usedCount} >= ${coupons.maxUses}), false)`;
  return and(
    view === 'ended' ? ended : undefined,
    view === 'scheduled' ? sql`(not ${ended} and coalesce(${coupons.startsAt} > now(), false))` : undefined,
    view === 'active' ? sql`(not ${ended} and (${coupons.startsAt} is null or ${coupons.startsAt} <= now()))` : undefined,
    query ? ilike(coupons.code, '%' + query.replace(/[\\%_]/g, '\\$&') + '%') : undefined,
  );
}
export async function countCoupons(view?: CouponView, query?: string) {
  const [row] = await db().select({ n: count() }).from(coupons).where(viewWhere(view, query));
  return row.n;
}
/** The figures above the coupons list: how many are in each state, total uses and how many end within a week. Read-only. */
export async function couponSummary() {
  const { rows } = await db().execute<{
    active: number;
    scheduled: number;
    ended: number;
    uses: number;
    reserved: number;
    endingSoon: number;
  }>(sql`
    with c as (
      select k.code, k.starts_at, k.ends_at, k.max_uses,
        (select count(*) from ${reservations} r where r.code=k.code and r.state='used')::int as used,
        (select count(*) from ${reservations} r where r.code=k.code and r.state='reserved')::int as reserved
      from ${coupons} k),
    s as (
      select *, coalesce(ends_at <= now() or (max_uses is not null and used >= max_uses), false) as ended from c)
    select
      count(*) filter (where not ended and (starts_at is null or starts_at <= now()))::int as active,
      count(*) filter (where not ended and starts_at > now())::int as scheduled,
      count(*) filter (where ended)::int as ended,
      coalesce(sum(used),0)::int as uses,
      coalesce(sum(reserved),0)::int as reserved,
      count(*) filter (where not ended and ends_at > now() and ends_at <= now() + interval '7 days')::int as "endingSoon"
    from s`);
  return rows[0];
}
export async function listCoupons(limit: number, offset: number, view?: CouponView, query?: string) {
  const rows = await db()
    .select({
      code: coupons.code,
      courseId: coupons.courseId,
      kind: coupons.kind,
      value: coupons.value,
      currency: coupons.currency,
      startsAt: coupons.startsAt,
      endsAt: coupons.endsAt,
      maxUses: coupons.maxUses,
      used: sql<number>`count(*) filter(where ${reservations.state}='used')::int`,
      reserved: sql<number>`count(*) filter(where ${reservations.state}='reserved')::int`,
    })
    .from(coupons)
    .leftJoin(reservations, eq(reservations.code, coupons.code))
    .where(viewWhere(view, query))
    .groupBy(coupons.code)
    .orderBy(desc(coupons.code))
    .limit(limit)
    .offset(offset);
  return rows.map((r) => ({
    ...r,
    startsAt: r.startsAt?.toISOString() ?? null,
    endsAt: r.endsAt?.toISOString() ?? null,
  }));
}
// Lock the coupon row before counting. Each commit consumes one of the remaining slots.
export async function discount(
  tx: Transaction,
  code: string,
  courseId: string,
  currency: string,
  minor: number,
) {
  const [coupon] = await tx.select().from(coupons).where(eq(coupons.code, code)).for('update');
  const now = new Date();
  if (
    !coupon ||
    (coupon.courseId && coupon.courseId !== courseId) ||
    (coupon.startsAt && coupon.startsAt > now) ||
    (coupon.endsAt && coupon.endsAt <= now) ||
    (coupon.currency && coupon.currency !== currency)
  )
    throw new CommerceError(409, 'coupon_unavailable');
  if (coupon.maxUses !== null) {
    const [usage] = await tx
      .select({ n: count() })
      .from(reservations)
      .where(and(eq(reservations.code, code), inArray(reservations.state, ['reserved', 'used'])));
    if (usage.n >= coupon.maxUses) throw new CommerceError(409, 'coupon_unavailable');
  }
  return coupon.kind === 'percent'
    ? Math.round((minor * coupon.value) / 100)
    : Math.min(minor, coupon.value);
}
export async function reserve(tx: Transaction, code: string, orderId: string) {
  await tx.insert(reservations).values({ code, orderId, state: 'reserved' });
}
export async function settleCoupon(tx: Transaction, orderId: string, state: 'used' | 'released') {
  await tx
    .update(reservations)
    .set({ state })
    .where(and(eq(reservations.orderId, orderId), eq(reservations.state, 'reserved')));
}
/** Course names for the coupon form and list. Read-only on the spine. */
export async function courseChoices() {
  return db()
    .select({ id: courses.id, title: courses.title })
    .from(courses)
    .orderBy(courses.title, courses.id);
}

import { groupMembers } from '../../groups';
import { sellingMetrics } from './selling';
import { and, asc, count, eq, gte, lt, sql, or, isNull, inArray } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { orders } from '../../../platform/db/schema';
import { billingOrderCourses, billingPayments, courseAccess, type Period } from '../../billing';

export async function analytics(period: Period & { groupId?: string }) {
  const course = and(
    period.courseId
    ? sql`(${orders.courseId}=${period.courseId} or exists(select 1 from ${billingOrderCourses} oc where oc.course_id=${period.courseId} and oc.order_id=coalesce(${billingPayments.planOrderId},${orders.id})))`
    : undefined,
    period.groupId
      ? inArray(
          orders.userId,
          db()
            .select({ id: groupMembers.userId })
            .from(groupMembers)
            .where(eq(groupMembers.groupId, period.groupId)),
        )
      : undefined,
  );
  // Old spine orders have no payment timestamp. Their recorded creation date is the fallback.
  const paidAt = sql`coalesce(${billingPayments.paidAt},${orders.createdAt})`;
  const earned = sql`case when ${billingPayments.orderId} is null and ${orders.status}='refunded' then 0 else ${orders.amountMinor}-coalesce(${billingPayments.reversedMinor},0) end`;
  const withinPaymentRange = or(
    and(gte(billingPayments.paidAt, period.from), lt(billingPayments.paidAt, period.to)),
    and(
      isNull(billingPayments.orderId),
      gte(orders.createdAt, period.from),
      lt(orders.createdAt, period.to),
    ),
  );
  const day = sql<string>`to_char(${paidAt} at time zone 'UTC','YYYY-MM-DD')`;
  const [totals, revenue, learning, selling] = await Promise.all([
    db()
      .select({
        orders: count(),
        // Free enrolments are orders but not sales; a sale refunded in full keeps nothing.
        sales: sql<number>`count(*) filter (where ${orders.amountMinor}>0 and ${orders.status} in ('paid','refunded') and ${earned}>0)`.mapWith(Number),
        refunded: sql<number>`count(*) filter (where ${orders.amountMinor}>0 and ${orders.status} in ('paid','refunded') and ${earned}<=0)`.mapWith(Number),
        free: sql<number>`count(*) filter (where ${orders.amountMinor}=0 and ${orders.status}='paid')`.mapWith(Number),
      })
      .from(orders)
      .leftJoin(billingPayments, eq(billingPayments.orderId, orders.id))
      .where(and(course, gte(orders.createdAt, period.from), lt(orders.createdAt, period.to))),
    db()
      .select({
        day,
        currency: orders.currency,
        amountMinor: sql<number>`sum(${earned})`.mapWith(Number),
      })
      .from(orders)
      .leftJoin(billingPayments, eq(orders.id, billingPayments.orderId))
      .where(
        and(
          course,
          inArray(orders.status, ['paid', 'refunded']),
          sql`${orders.amountMinor}>0`,
          withinPaymentRange,
        ),
      )
      .groupBy(day, orders.currency)
      .orderBy(asc(day), asc(orders.currency)),
    courseAccess().then((c) => c.getLearningMetrics(period)),
    sellingMetrics(period),
  ]);
  return {
    from: period.from.toISOString(),
    to: period.to.toISOString(),
    orders: totals[0].orders,
    sales: totals[0].sales,
    refunded: totals[0].refunded,
    free: totals[0].free,
    revenue,
    selling,
    ...learning,
    courses: learning.courses.map((c) => ({
      ...c,
      completionRate: c.enrolments ? c.cohortCompleted / c.enrolments : null,
    })),
    lessons: learning.lessons.map((l) => ({
      ...l,
      dropOff: l.reached - l.cohortCompleted,
      dropOffRate: l.reached ? (l.reached - l.cohortCompleted) / l.reached : null,
    })),
  };
}

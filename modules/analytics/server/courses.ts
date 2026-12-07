import { asc, sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses, orders } from '../../../platform/db/schema';
import { billingOrderCourses, billingPayments } from '../../billing';

/** Course names for the dashboard filter. Read-only on the spine. */
export async function courseChoices() {
  return db()
    .select({ id: courses.id, title: courses.title })
    .from(courses)
    .orderBy(asc(courses.title), asc(courses.id));
}

/**
 * What sold in a period: money kept per course or offer (a bundle counts under its own name), per
 * currency, best first. Read-only, for the dashboard's ranking.
 */
export async function salesByItem(period: { from: Date; to: Date; courseId?: string }) {
  const { rows } = await db().execute<{ title: string; currency: string; amountMinor: number; sold: number }>(sql`
    select coalesce(p.title, c.title) as title, o.currency,
      sum(o.amount_minor - coalesce(p.reversed_minor, 0))::float8 as "amountMinor",
      count(*)::int as sold
    from ${orders} o
    join ${courses} c on c.id = o.course_id
    left join ${billingPayments} p on p.order_id = o.id
    where o.status in ('paid','refunded') and o.amount_minor > 0
      and coalesce(p.paid_at, o.created_at) >= ${period.from.toISOString()}
      and coalesce(p.paid_at, o.created_at) < ${period.to.toISOString()}
      ${period.courseId ? sql`and (o.course_id = ${period.courseId} or exists(select 1 from ${billingOrderCourses} oc where oc.order_id = o.id and oc.course_id = ${period.courseId}))` : sql``}
    group by 1, 2
    order by 3 desc
    limit 8`);
  return rows;
}

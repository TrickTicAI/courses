import { and, asc, desc, eq, gte, ilike, lt, sql, type SQL } from 'drizzle-orm';
import { z } from '@hono/zod-openapi';
import { db } from '../../../platform/db';
import { orders, courses, user } from '../../../platform/db/schema';
import { billingPayments, billingEvents, billingPlans, billingOrderCourses } from '../../billing';
import { CommerceError, dateFilters, orderStatusSchema, validatePeriod } from '../index';
/** The states the list filters by: an order's own status, with a paid order of nothing apart as a free enrolment. */
export const orderViewSchema = z.enum([...orderStatusSchema.options, 'free']);
export type OrderView = z.infer<typeof orderViewSchema>;
export const filterSchema = dateFilters.extend({
  email: z.string().trim().min(1).max(254).optional(),
  status: orderViewSchema.optional(),
  coupon: z.string().trim().max(40).optional(),
});
type Filters = z.infer<typeof filterSchema>;
const status = sql<
  z.infer<typeof orderStatusSchema>
>`case when ${billingPayments.disputed} then 'disputed' else ${orders.status}::text end`;
// The summary's and the filter's state: a free enrolment is never counted or listed as paid.
const view = sql<OrderView>`case when ${billingPayments.disputed} then 'disputed' when ${orders.status}='paid' and ${orders.amountMinor}=0 then 'free' else ${orders.status}::text end`;
function where(f: Filters) {
  validatePeriod(f.from, f.to);
  return and(
    f.courseId
      ? sql`(${orders.courseId}=${f.courseId} or exists(select 1 from ${billingOrderCourses} where ${billingOrderCourses.orderId}=coalesce(${billingPayments.planOrderId},${orders.id}) and ${billingOrderCourses.courseId}=${f.courseId}))`
      : undefined,
    f.status ? eq(view, f.status) : undefined,
    f.from ? gte(orders.createdAt, new Date(f.from)) : undefined,
    f.to ? lt(orders.createdAt, new Date(f.to)) : undefined,
    f.email ? ilike(orders.email, '%' + f.email.replace(/[\\%_]/g, '\\$&') + '%') : undefined,
    f.coupon ? eq(billingPayments.couponCode, f.coupon.toUpperCase()) : undefined,
  );
}
function selectOrders(predicate: SQL | undefined) {
  return db()
    .select({
      id: orders.id,
      courseId: orders.courseId,
      title: sql<string>`coalesce(${billingPayments.title},${courses.title})`,
      userId: orders.userId,
      name: user.name,
      email: orders.email,
      kind: sql<
        'course' | 'bundle' | 'membership' | 'instalment'
      >`coalesce(${billingPayments.kind},'course')`,
      taxMinor: sql<number>`coalesce(${billingPayments.taxMinor},0)`,
      netMinor: sql<number>`${orders.amountMinor}-coalesce(${billingPayments.taxMinor},0)`,
      keepAccess: billingPlans.keepAccess,
      provider: billingPayments.provider,
      amountMinor: orders.amountMinor,
      reversedMinor: sql<number>`coalesce(${billingPayments.reversedMinor},case when ${orders.status}='refunded' then ${orders.amountMinor} else 0 end)`,
      originalMinor: sql<number>`coalesce(${billingPayments.originalMinor},${orders.amountMinor})`,
      currency: orders.currency,
      coupon: billingPayments.couponCode,
      status,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(courses, eq(courses.id, orders.courseId))
    .leftJoin(user, eq(user.id, orders.userId))
    .leftJoin(billingPayments, eq(orders.id, billingPayments.orderId))
    .leftJoin(billingPlans, eq(billingPayments.planOrderId, billingPlans.orderId))
    .where(predicate)
    .orderBy(desc(orders.createdAt), desc(orders.id));
}
export async function listOrders(filter: Filters, limit: number, offset: number) {
  const rows = await selectOrders(where(filter))
    .limit(limit + 1)
    .offset(offset);
  return {
    items: rows.slice(0, limit).map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    hasMore: rows.length > limit,
  };
}
/**
 * The figures above the orders list: how many orders are in each state, and the money kept from
 * paid orders in the last `days` days and the period before it, per currency. Read-only.
 */
export async function orderSummary(days = 30, now = new Date()) {
  const start = new Date(now.getTime() - days * 86400000);
  const before = new Date(start.getTime() - days * 86400000);
  const kept = sql<number>`${orders.amountMinor}-coalesce(${billingPayments.reversedMinor},case when ${orders.status}='refunded' then ${orders.amountMinor} else 0 end)`;
  const [byStatus, money] = await Promise.all([
    db()
      .select({ status: view, count: sql<number>`count(*)::int` })
      .from(orders)
      .leftJoin(billingPayments, eq(orders.id, billingPayments.orderId))
      .groupBy(view),
    db()
      .select({
        currency: orders.currency,
        current: sql<number>`coalesce(sum(${kept}) filter (where ${orders.createdAt} >= ${start.toISOString()}),0)::float8`,
        previous: sql<number>`coalesce(sum(${kept}) filter (where ${orders.createdAt} < ${start.toISOString()}),0)::float8`,
        refunded: sql<number>`coalesce(sum(coalesce(${billingPayments.reversedMinor},0)) filter (where ${orders.createdAt} >= ${start.toISOString()}),0)::float8`,
      })
      .from(orders)
      .leftJoin(billingPayments, eq(orders.id, billingPayments.orderId))
      .where(
        and(
          gte(orders.createdAt, before),
          sql`${orders.status} in ('paid','refunded')`,
        ),
      )
      .groupBy(orders.currency)
      .orderBy(desc(sql`sum(${kept})`)),
  ]);
  const counts: Record<OrderView, number> = { pending: 0, paid: 0, free: 0, cancelled: 0, refunded: 0, disputed: 0 };
  for (const row of byStatus) counts[row.status] = row.count;
  return { counts, total: byStatus.reduce((sum, row) => sum + row.count, 0), revenue: money };
}
export async function detail(id: string) {
  const [row] = await selectOrders(eq(orders.id, id));
  if (!row) throw new CommerceError(404, 'order_not_found');
  const history = await db()
    .select({
      id: billingEvents.id,
      kind: billingEvents.kind,
      status: billingEvents.status,
      at: billingEvents.occurredAt,
    })
    .from(billingEvents)
    .where(eq(billingEvents.orderId, id))
    // Stripe stamps events in whole seconds, so within a second the order's own creation comes first.
    .orderBy(
      sql`date_trunc('second', ${billingEvents.occurredAt})`,
      sql`case when ${billingEvents.id} like 'create:%' then 0 else 1 end`,
      asc(billingEvents.occurredAt),
      asc(billingEvents.id),
    );
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    events: history.map((e) => ({ ...e, at: e.at.toISOString() })),
  };
}
function csvCell(value: unknown) {
  const s = String(value ?? '');
  const safe = /^[\s]*[=+@-]|^[\r\n\t]/.test(s) ? "'" + s : s;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function exportOrders(filter: Filters) {
  const predicate = where(filter);
  const encoder = new TextEncoder();
  const line = (values: unknown[]) => values.map(csvCell).join(',') + '\r\n';
  let lastId: string | undefined;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          line([
            'id',
            'email',
            'course',
            'course_id',
            'amount_minor',
            'currency',
            'coupon',
            'status',
            'created_at',
            'kind',
            'net_minor',
            'tax_minor',
          ]),
        ),
      );
    },
    async pull(controller) {
      // Keep the database timestamp's microseconds when paging through tied order times.
      const next = lastId
        ? sql`(${orders.createdAt},${orders.id}) < (select created_at,id from orders where id=${lastId})`
        : undefined;
      const rows = await selectOrders(and(predicate, next)).limit(500);
      if (rows.length) {
        controller.enqueue(
          encoder.encode(
            rows
              .map((r) =>
                line([
                  r.id,
                  r.email,
                  r.title,
                  r.courseId,
                  r.amountMinor,
                  r.currency,
                  r.coupon,
                  r.status,
                  r.createdAt.toISOString(),
                  r.kind,
                  r.netMinor,
                  r.taxMinor,
                ]),
              )
              .join(''),
          ),
        );
        lastId = rows[rows.length - 1].id;
      }
      if (rows.length < 500) controller.close();
    },
  });
}

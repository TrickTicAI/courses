import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, integer, timestamp, index, check } from 'drizzle-orm/pg-core';
import { courses, orders } from '../../../platform/db/schema';
export const coupons = pgTable(
  'coupons_codes',
  {
    code: text().primaryKey(),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'restrict' }),
    kind: text().$type<'percent' | 'fixed'>().notNull(),
    value: integer().notNull(),
    currency: text(),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    maxUses: integer('max_uses'),
  },
  (t) => [
    index().on(t.courseId),
    check(
      'coupon_value',
      sql`${t.value}>0 and ((${t.kind}='percent' and ${t.value}<=100 and ${t.currency} is null) or (${t.kind}='fixed' and ${t.currency} is not null))`,
    ),
    check('coupon_limit', sql`${t.maxUses} is null or ${t.maxUses}>0`),
  ],
);
export const reservations = pgTable(
  'coupons_reservations',
  {
    orderId: uuid('order_id')
      .primaryKey()
      .references(() => orders.id, { onDelete: 'restrict' }),
    code: text()
      .notNull()
      .references(() => coupons.code),
    state: text().$type<'reserved' | 'used' | 'released'>().notNull(),
  },
  (t) => [index().on(t.code, t.state)],
);

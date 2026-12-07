import type { InterfaceLocale } from '../../../platform/i18n/locales';
import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  integer,
  text,
  boolean,
  index,
  primaryKey,
  uniqueIndex,
  timestamp,
  check,
} from 'drizzle-orm/pg-core';
import { courses, orders, user } from '../../../platform/db/schema';

export const billingPrices = pgTable(
  'billing_prices',
  {
    courseId: uuid('course_id')
      .primaryKey()
      .references(() => courses.id, { onDelete: 'cascade' }),
    amountMinor: integer('amount_minor').notNull(),
    currency: text().notNull(),
  },
  (t) => [check('billing_price_amount', sql`${t.amountMinor} BETWEEN 0 AND 99999999`)],
);
export const billingPayments = pgTable(
  'billing_payments',
  {
    orderId: uuid('order_id')
      .primaryKey()
      .references(() => orders.id, { onDelete: 'restrict' }),
    requestKey: uuid('request_key').notNull().unique(),
    requestHash: text('request_hash').notNull(),
    title: text().notNull(),
    locale: text().notNull(),
    testMode: boolean('test_mode'),
    sessionId: text('session_id').unique(),
    checkoutUrl: text('checkout_url'),
    intentId: text('intent_id').unique(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    disputed: boolean().notNull().default(false),
    reversedMinor: integer('reversed_minor').notNull().default(0),
    originalMinor: integer('original_minor').notNull(),
    couponCode: text('coupon_code'),
    growContact: text('grow_contact'),
    growProcessToken: text('grow_process_token'),
    provider: text({ enum: ['stripe', 'grow'] })
      .notNull()
      .default('stripe'),
    taxMode: text('tax_mode', { enum: ['manual', 'stripe'] })
      .notNull()
      .default('manual'),
    taxBehavior: text('tax_behavior', { enum: ['inclusive', 'exclusive'] })
      .notNull()
      .default('inclusive'),
    taxMinor: integer('tax_minor').notNull().default(0),
    quotedMinor: integer('quoted_minor'),
    affiliateId: text('affiliate_id').references(() => user.id, { onDelete: 'restrict' }),
    commissionBps: integer('commission_bps').notNull().default(0),
    recoveryToken: uuid('recovery_token').unique(),
    recoverySentAt: timestamp('recovery_sent_at', { withTimezone: true }),
    recoveredFrom: uuid('recovered_from'),
    offerId: uuid('offer_id'),
    planOrderId: uuid('plan_order_id'),
    stripeInvoiceId: text('stripe_invoice_id').unique(),
    kind: text({ enum: ['course', 'bundle', 'membership', 'instalment'] })
      .notNull()
      .default('course'),
    interval: text({ enum: ['month', 'year'] }),
    instalments: integer(),
    allCourses: boolean('all_courses').notNull().default(false),
  },
  (t) => [index().on(t.paidAt), index().on(t.couponCode)],
);
export const billingEvents = pgTable(
  'billing_events',
  {
    id: text().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    kind: text().notNull(),
    status: text().notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.orderId, t.occurredAt)],
);
export const billingMail = pgTable('billing_mail', {
  id: uuid().defaultRandom().primaryKey(),
  payload: text().notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});

export const billingManualGrants = pgTable(
  'billing_manual_grants',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    active: boolean().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.courseId] }), index().on(t.courseId)],
);

export const offerKinds = ['bundle', 'membership', 'instalment'] as const;
export const billingOffers = pgTable('billing_offers', {
  id: uuid().defaultRandom().primaryKey(),
  title: text().notNull(),
  kind: text({ enum: offerKinds }).notNull(),
  amountMinor: integer('amount_minor').notNull(),
  currency: text().notNull(),
  interval: text({ enum: ['month', 'year'] }),
  instalments: integer(),
  allCourses: boolean('all_courses').notNull().default(false),
  published: boolean().notNull().default(true),
});
export const billingOfferCourses = pgTable(
  'billing_offer_courses',
  {
    offerId: uuid('offer_id')
      .notNull()
      .references(() => billingOffers.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
  },
  (t) => [primaryKey({ columns: [t.offerId, t.courseId] })],
);

// Immutable purchase contents. Historic single-course sales use the course on the spine order.
export const billingOrderCourses = pgTable(
  'billing_order_courses',
  {
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.courseId] })],
);

export const billingPlans = pgTable('billing_plans', {
  orderId: uuid('order_id')
    .primaryKey()
    .references(() => orders.id, { onDelete: 'restrict' }),
  subscriptionId: text('subscription_id').unique(),
  customerId: text('customer_id'),
  paidThrough: timestamp('paid_through', { withTimezone: true }),
  cancelAt: timestamp('cancel_at', { withTimezone: true }),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  stateAt: timestamp('state_at', { withTimezone: true }),
  paidCount: integer('paid_count').notNull().default(0),
  keepAccess: boolean('keep_access').notNull().default(false),
});

export const billingDocumentNumbers = pgTable('billing_document_numbers', {
  series: text().primaryKey(),
  last: integer().notNull(),
});
export const billingDocuments = pgTable(
  'billing_documents',
  {
    number: integer().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    kind: text({ enum: ['invoice', 'credit'] }).notNull(),
    creditedThrough: integer('credited_through').notNull().default(0),
    invoiceNumber: integer('invoice_number'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
    sellerName: text('seller_name').notNull(),
    sellerAddress: text('seller_address').notNull(),
    sellerTaxId: text('seller_tax_id').notNull(),
    buyer: text().notNull(),
    title: text().notNull(),
    locale: text().$type<InterfaceLocale>().notNull(),
    currency: text().notNull(),
    netMinor: integer('net_minor').notNull(),
    taxMinor: integer('tax_minor').notNull(),
    totalMinor: integer('total_minor').notNull(),
  },
  (t) => [uniqueIndex().on(t.orderId, t.kind, t.creditedThrough)],
);

export const billingAffiliates = pgTable('billing_affiliates', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'restrict' }),
  code: uuid().defaultRandom().notNull().unique(),
});
export const billingCommissions = pgTable('billing_commissions', {
  orderId: uuid('order_id')
    .primaryKey()
    .references(() => orders.id, { onDelete: 'restrict' }),
  affiliateId: text('affiliate_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
  amountMinor: integer('amount_minor').notNull(),
  earnedMinor: integer('earned_minor').notNull(),
  currency: text().notNull(),
});
export const billingPayouts = pgTable(
  'billing_payouts',
  {
    id: uuid().defaultRandom().primaryKey(),
    affiliateId: text('affiliate_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    amountMinor: integer('amount_minor').notNull(),
    currency: text().notNull(),
    reference: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex().on(t.affiliateId, t.reference)],
);
export const billingRecoveryOptouts = pgTable('billing_recovery_optouts', {
  email: text().primaryKey(),
});

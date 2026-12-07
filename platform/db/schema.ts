import { sql } from 'drizzle-orm';
import {
  pgTable,
  text,
  boolean,
  bigint,
  timestamp,
  uuid,
  integer,
  jsonb,
  index,
  uniqueIndex,
  check,
  pgEnum,
} from 'drizzle-orm/pg-core';

const instant = (name: string) => timestamp(name, { withTimezone: true });
const created = () => instant('created_at').defaultNow().notNull();
const updated = () =>
  instant('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date());
const id = () => uuid('id').defaultRandom().primaryKey();

export const role = pgEnum('role', ['owner', 'admin', 'instructor', 'learner']);
export const user = pgTable('users', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text(),
  role: role().default('learner').notNull(),
  banned: boolean().default(false).notNull(),
  banReason: text('ban_reason'),
  banExpires: instant('ban_expires'),
  createdAt: created(),
  updatedAt: updated(),
  twoFactorEnabled: boolean('two_factor_enabled').default(false).notNull(),
});
export const session = pgTable(
  'sessions',
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: instant('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    impersonatedBy: text('impersonated_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: created(),
    updatedAt: updated(),
    secondStepVerified: boolean('second_step_verified').default(false).notNull(),
  },
  (t) => [index().on(t.userId), index().on(t.impersonatedBy), index().on(t.expiresAt)],
);
export const account = pgTable(
  'accounts',
  {
    id: text().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    password: text(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: instant('access_token_expires_at'),
    refreshTokenExpiresAt: instant('refresh_token_expires_at'),
    scope: text(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index().on(t.userId), uniqueIndex().on(t.providerId, t.accountId)],
);
export const twoFactor = pgTable('auth_two_factors', {
  id: text().primaryKey(), userId: text('user_id').notNull().references(() => user.id,{onDelete:'cascade'}),
  secret:text().notNull(), backupCodes:text('backup_codes').notNull(), verified:boolean().default(true),
  failedVerificationCount:integer('failed_verification_count').default(0), lockedUntil:instant('locked_until'),
},t=>[index().on(t.userId),index().on(t.secret)]);
export const passkey = pgTable('auth_passkeys', {
  id:text().primaryKey(),userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),
  name:text(), publicKey:text('public_key').notNull(),credentialID:text('credential_id').notNull().unique(),
  counter:bigint({mode:'number'}).notNull(),deviceType:text('device_type').notNull(),
  backedUp:boolean('backed_up').notNull(),transports:text(),createdAt:created(),aaguid:text(),
},t=>[index().on(t.userId)]);
export const verification = pgTable(
  'verifications',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: instant('expires_at').notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index().on(t.identifier), index().on(t.expiresAt)],
);
export const rateLimit = pgTable(
  'rate_limits',
  {
    id: text().primaryKey(),
    key: text().notNull().unique(),
    count: integer().notNull(),
    lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
  },
  (t) => [index().on(t.lastRequest)],
);
export const settings = pgTable('settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: updated(),
});
export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
    action: text().notNull(),
    subject: text().notNull(),
    createdAt: created(),
  },
  (t) => [index().on(t.actorId), index().on(t.subject, t.createdAt), index().on(t.createdAt)],
);
export const mediaAssets = pgTable(
  'media_assets',
  {
    id: id(),
    ownerId: text('owner_id').references(() => user.id, { onDelete: 'set null' }),
    url: text().notNull(),
    mimeType: text('mime_type').notNull(),
    createdAt: created(),
  },
  (t) => [index().on(t.ownerId)],
);
export const courseStatus = pgEnum('course_status', ['draft', 'published', 'archived']);
export const courses = pgTable(
  'courses',
  {
    id: id(),
    slug: text().notNull().unique(),
    title: text().notNull(),
    status: courseStatus().default('draft').notNull(),
    coverId: uuid('cover_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index().on(t.coverId), index().on(t.status, t.createdAt)],
);
export const sections = pgTable(
  'sections',
  {
    id: id(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    position: integer().notNull(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex().on(t.courseId, t.position),
    check('section_position', sql`${t.position} >= 0`),
  ],
);
export const lessons = pgTable(
  'lessons',
  {
    id: id(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    position: integer().notNull(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex().on(t.sectionId, t.position),
    check('lesson_position', sql`${t.position} >= 0`),
  ],
);
export const enrolmentStatus = pgEnum('enrolment_status', ['active', 'revoked']);
export const enrolments = pgTable(
  'enrolments',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    source: text().notNull(),
    status: enrolmentStatus().notNull().default('active'),
    expiresAt: instant('expires_at'),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex().on(t.userId, t.courseId),
    index().on(t.courseId),
    index().on(t.status, t.expiresAt),
  ],
);
export const orderStatus = pgEnum('order_status', ['pending', 'paid', 'refunded', 'cancelled']);
export const orders = pgTable(
  'orders',
  {
    id: id(),
    userId: text('user_id').references(() => user.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    email: text().notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text().notNull(),
    providerReference: text('provider_reference').unique(),
    status: orderStatus().notNull().default('pending'),
    createdAt: created(),
  },
  (t) => [
    index().on(t.userId, t.createdAt),
    index().on(t.courseId),
    index().on(t.status, t.createdAt),
    check('order_amount', sql`${t.amountMinor} >= 0`),
    check('order_currency', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
);

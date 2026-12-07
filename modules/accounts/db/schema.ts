import { pgTable, text, uuid, timestamp, index } from 'drizzle-orm/pg-core';
import { courses, orders, role, user } from '../../../platform/db/schema';
export const preferences = pgTable('accounts_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  locale: text().notNull(),
  theme: text().notNull().default('system'),
});
// Only the digest persists. The invitation can still be listed or revoked by its public ID.
export const invitations = pgTable(
  'accounts_invitations',
  {
    id: uuid().defaultRandom().primaryKey(),
    digest: text().notNull().unique(),
    email: text(),
    role: role().notNull().default('learner'),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'cascade' }),
    issuerId: text('issuer_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    importedCourses: uuid('imported_courses').array(),
  },
  (t) => [index().on(t.orderId), index().on(t.createdAt)],
);

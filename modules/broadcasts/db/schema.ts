import {
  pgTable,
  uuid,
  text,
  timestamp,
  uniqueIndex,
  index,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { user } from '../../../platform/db/schema';
export const campaigns = pgTable('broadcasts_campaigns', {
  id: uuid().primaryKey(),
  locale: text().notNull(),
  subject: text().notNull(),
  body: text().notNull(),
  audience: text().notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
const userId = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });
export const deliveries = pgTable(
  'broadcasts_deliveries',
  {
    id: uuid().defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    status: text().$type<'pending' | 'sent' | 'failed' | 'skipped'>().notNull().default('pending'),
  },
  (t) => [uniqueIndex().on(t.campaignId, t.userId), index().on(t.userId)],
);
export const mailGroups = pgTable('broadcasts_groups', {
  id: uuid().defaultRandom().primaryKey(),
  name: text().notNull().unique(),
});
export const mailMembers = pgTable(
  'broadcasts_members',
  {
    groupId: uuid('group_id')
      .notNull()
      .references(() => mailGroups.id, { onDelete: 'cascade' }),
    userId: userId(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index().on(t.userId)],
);
export const optOuts = pgTable('broadcasts_unsubscribed', { userId: userId().primaryKey() });

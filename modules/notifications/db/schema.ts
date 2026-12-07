import { pgTable, text, boolean, primaryKey } from 'drizzle-orm/pg-core';
import { user } from '../../../platform/db/schema';
export const kinds = ['unlock', 'reviewed', 'reply'] as const;
export type TeachingNotice = (typeof kinds)[number];
export const preferences = pgTable(
  'notifications_preferences',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text().$type<TeachingNotice>().notNull(),
    enabled: boolean().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind] })],
);

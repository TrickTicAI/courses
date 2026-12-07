import { sql } from 'drizzle-orm';
import { check, pgTable, integer, timestamp } from 'drizzle-orm/pg-core';
export const installation = pgTable(
  'setup_installation',
  {
    id: integer().primaryKey().default(1),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [check('setup_singleton', sql`${t.id} = 1`)],
);

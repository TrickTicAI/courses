import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../../../platform/db/schema';
export const erasureRequests = pgTable('privacy_erasure_requests', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
});

import { pgTable, uuid, timestamp } from 'drizzle-orm/pg-core';
export const sampleReceipts = pgTable('sample_receipts', {
  id: uuid().primaryKey(),
  processedAt: timestamp('processed_at', { withTimezone: true }).defaultNow().notNull(),
});

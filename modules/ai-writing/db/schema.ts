import { pgTable, date, integer } from 'drizzle-orm/pg-core';
export const usage = pgTable('ai_writing_usage', {
  month: date().primaryKey(),
  requests: integer().notNull(),
  tokens: integer().notNull(),
});

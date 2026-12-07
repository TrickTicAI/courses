import { pgTable, text, bigint } from 'drizzle-orm/pg-core';
export type Backend = 'local' | 's3';
export const objects = pgTable('storage_objects', {
  key: text().primaryKey(),
  backend: text().$type<Backend>().notNull(),
  size: bigint({ mode: 'number' }).notNull(),
  digest: text().notNull(),
  previous: text().$type<Backend>(),
});

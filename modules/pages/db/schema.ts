import { pgTable, text, integer, jsonb, primaryKey, timestamp } from 'drizzle-orm/pg-core';
import type { PageDocument } from '../model';
export const pages = pgTable(
  'pages_documents',
  {
    slug: text().notNull(),
    locale: text().notNull(),
    revision: integer().notNull(),
    draft: jsonb().$type<PageDocument>().notNull(),
    published: jsonb().$type<PageDocument>(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.slug, t.locale] })],
);

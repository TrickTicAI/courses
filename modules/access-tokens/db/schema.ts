import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { user } from '../../../platform/db/schema';
import type { Permission } from '../model';

export const tokens = pgTable(
  'access_tokens',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    digest: text().notNull().unique(),
    permissions: text().$type<Permission>().array().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [index().on(t.ownerId)],
);

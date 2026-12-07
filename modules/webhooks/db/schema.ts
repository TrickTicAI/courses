import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  jsonb,
  integer,
  index,
} from 'drizzle-orm/pg-core';
import type { EventName } from '../model';
export const subscriptions = pgTable('webhook_subscriptions', {
  id: uuid().primaryKey().defaultRandom(),
  url: text().notNull(),
  events: text().$type<EventName>().array().notNull(),
  secret: text().notNull(),
  enabled: boolean().notNull().default(true),
});
export const deliveries = pgTable(
  'webhook_deliveries',
  {
    id: uuid().primaryKey().defaultRandom(),
    endpointId: uuid('endpoint_id')
      .notNull()
      .references(() => subscriptions.id),
    eventId: uuid('event_id').notNull(),
    event: text().$type<EventName>().notNull(),
    data: jsonb().$type<Record<string, string>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    status: text().notNull().default('pending'),
  },
  (t) => [index().on(t.endpointId, t.createdAt)],
);
export const attempts = pgTable(
  'webhook_attempts',
  {
    id: uuid().primaryKey().defaultRandom(),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => deliveries.id),
    at: timestamp({ withTimezone: true }).defaultNow().notNull(),
    httpStatus: integer('http_status'),
    response: text().notNull(),
  },
  (t) => [index().on(t.deliveryId, t.at)],
);

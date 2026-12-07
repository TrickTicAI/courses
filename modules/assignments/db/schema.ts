import {
  pgTable,
  text,
  integer,
  uuid,
  timestamp,
  boolean,
  customType,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { lessons, user } from '../../../platform/db/schema';
export const assignments = pgTable('assignments_tasks', {
  lessonId: uuid('lesson_id')
    .notNull()
    .references(() => lessons.id, { onDelete: 'cascade' })
    .primaryKey(),
  prompt: text().notNull(),
  required: boolean().notNull(),
});

export const submissions = pgTable(
  'assignments_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    link: text(),
    state: text()
      .$type<'pending' | 'passed' | 'failed' | 'superseded'>()
      .default('pending')
      .notNull(),
    feedback: text(),
    score: integer(),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    attempt: integer().notNull(),
  },
  (t) => [uniqueIndex().on(t.lessonId, t.userId, t.attempt), index().on(t.lessonId, t.state)],
);

const bytes = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
export const attachments = pgTable(
  'assignments_files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissionId: uuid('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    data: bytes().notNull(),
  },
  (t) => [index().on(t.submissionId)],
);

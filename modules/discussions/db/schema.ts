import {
  pgTable,
  text,
  uuid,
  boolean,
  timestamp,
  index,
  primaryKey,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { courses, lessons, user } from '../../../platform/db/schema';
export const discussionSettings = pgTable('discussions_course_settings', {
  courseId: uuid('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' })
    .primaryKey(),
  enabled: boolean().notNull(),
});
export const comments = pgTable(
  'discussions_comments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id').references((): AnyPgColumn => comments.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    instructor: boolean().notNull(),
    hidden: boolean().default(false).notNull(),
    removed: boolean().default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index().on(t.lessonId, t.createdAt)],
);
export const reports = pgTable(
  'discussions_reports',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userId] })],
);

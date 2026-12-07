import { pgTable, text, uuid, boolean, integer, primaryKey } from 'drizzle-orm/pg-core';
import { courses, user } from '../../../platform/db/schema';
export const reviews = pgTable(
  'reviews_ratings',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    rating: integer().notNull(),
    body: text().notNull(),
    hidden: boolean().default(false).notNull(),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.userId] })],
);

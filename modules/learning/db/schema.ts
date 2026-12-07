import { pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { courses, user } from '../../../platform/db/schema';
export const instructors = pgTable(
  'learning_instructors',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.userId] })],
);

import { pgTable, primaryKey, text, timestamp, uuid, index } from 'drizzle-orm/pg-core';
import { courses, user } from '../../../platform/db/schema';
export const groups = pgTable('groups_cohorts', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text().notNull(),
});
export const members = pgTable(
  'groups_members',
  {
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index().on(t.userId)],
);
export const groupCourses = pgTable(
  'groups_courses',
  {
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.courseId] })],
);

import { pgTable, uuid, integer, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { courses, lessons, sections } from '../../../platform/db/schema';
export const rules = pgTable(
  'release_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'cascade' }),
    opensAt: timestamp('opens_at', { withTimezone: true }),
    afterDays: integer('after_days'),
    requiredLessons: uuid('required_lessons').array().notNull(),
    requiredQuiz: uuid('required_quiz'),
  },
  (t) => [uniqueIndex().on(t.lessonId), uniqueIndex().on(t.sectionId)],
);

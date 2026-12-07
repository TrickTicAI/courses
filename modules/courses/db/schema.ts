import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  boolean,
  index,
  uniqueIndex,
  primaryKey,
  customType,
} from 'drizzle-orm/pg-core';
import { courses, sections, lessons, user, mediaAssets } from '../../../platform/db/schema';
import type { CourseInput, TextCopy, Locale } from '../server/content';
import type { QuizInput } from '../server/quiz-schema';

const courseId = () =>
  uuid('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' });
const lessonId = () =>
  uuid('lesson_id')
    .notNull()
    .references(() => lessons.id, { onDelete: 'cascade' });
const userId = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });
const id = () => uuid('id').defaultRandom().primaryKey();
const instant = (name: string) => timestamp(name, { withTimezone: true });
const created = () => instant('created_at').defaultNow().notNull();

export const courseDetails = pgTable('courses_details', {
  courseId: courseId().primaryKey(),
  position: integer().notNull().default(0),
  revision: integer().notNull(),
  defaultLocale: text('default_locale').$type<Locale>().notNull(),
  translations: jsonb().$type<CourseInput['translations']>().notNull(),
});
export const sectionDetails = pgTable('courses_section_details', {
  sectionId: uuid('section_id')
    .primaryKey()
    .references(() => sections.id, { onDelete: 'cascade' }),
  status: text().$type<'draft' | 'published'>().notNull(),
  titles: jsonb().$type<TextCopy>().notNull(),
});
export const lessonDetails = pgTable('courses_lesson_details', {
  lessonId: lessonId().primaryKey(),
  status: text().$type<'draft' | 'published'>().notNull(),
  preview: boolean().notNull(),
  translations: jsonb()
    .$type<CourseInput['sections'][number]['lessons'][number]['translations']>()
    .notNull(),
});
const bytes = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
export const files = pgTable(
  'courses_asset_files',
  {
    assetId: uuid('asset_id')
      .primaryKey()
      .references(() => mediaAssets.id, { onDelete: 'cascade' }),
    courseId: courseId(),
    name: text().notNull(),
    data: bytes(),
  },
  (t) => [index().on(t.courseId)],
);

export const grants = pgTable(
  'courses_access_sources',
  {
    courseId: courseId(),
    userId: userId(),
    source: text().notNull(),
    expiresAt: instant('expires_at'),
    revoked: boolean().notNull().default(false),
    gainedAt: instant('gained_at'),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.userId, t.source] }), index().on(t.userId)],
);
export const progress = pgTable(
  'courses_lesson_progress',
  {
    userId: userId(),
    lessonId: lessonId(),
    firstAt: created(),
    lastAt: instant('last_at').notNull(),
    completedAt: instant('completed_at'),
    watched: jsonb().$type<Record<string, number>>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] }), index().on(t.lessonId)],
);
export const activity = pgTable(
  'courses_activity',
  {
    id: id(),
    courseId: courseId(),
    userId: userId(),
    createdAt: created(),
  },
  (t) => [index().on(t.courseId, t.createdAt), index().on(t.userId)],
);
export const quizzes = pgTable(
  'courses_quizzes',
  {
    id: id(),
    courseId: courseId(),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    version: integer().notNull(),
    content: jsonb().$type<QuizInput>().notNull(),
  },
  (t) => [index().on(t.courseId), index().on(t.lessonId)],
);
export const attempts = pgTable(
  'courses_attempts',
  {
    id: id(),
    quizId: uuid('quiz_id')
      .notNull()
      .references(() => quizzes.id, { onDelete: 'cascade' }),
    userId: userId(),
    version: integer().notNull(),
    requestId: uuid('request_id').notNull(),
    correct: integer().notNull(),
    total: integer().notNull(),
    score: integer().notNull(),
    passed: boolean().notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex().on(t.quizId, t.userId, t.requestId), index().on(t.userId)],
);
export const certificates = pgTable(
  'courses_certificates',
  {
    id: id(),
    courseId: courseId(),
    userId: userId(),
    learner: text().notNull(),
    course: text().notNull(),
    school: text().notNull(),
    color: text().notNull(),
    locale: text().$type<Locale>().notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex().on(t.userId, t.courseId), index().on(t.courseId)],
);
export const events = pgTable(
  'courses_events',
  {
    id: id(),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'cascade' }),
    titles: jsonb().$type<TextCopy>().notNull(),
    url: text().notNull(),
    startsAt: instant('starts_at').notNull(),
    durationMinutes: integer().notNull(),
    intervalDays: integer().notNull(),
    occurrences: integer().notNull(),
    reminderMinutes: integer().notNull(),
    version: integer().notNull(),
  },
  (t) => [index().on(t.courseId), index().on(t.startsAt)],
);
export type NoticeType =
  'access' | 'certificate' | 'reminder' | 'announcement' | 'unlock' | 'reviewed' | 'reply';
export const notifications = pgTable(
  'courses_notifications',
  {
    id: id(),
    userId: userId(),
    type: text().$type<NoticeType>().notNull(),
    key: text().notNull(),
    titles: jsonb().$type<TextCopy>().notNull(),
    reference: text().notNull(),
    locale: text().$type<Locale>().notNull(),
    createdAt: created(),
    readAt: instant('read_at'),
    dismissedAt: instant('dismissed_at'),
    mailStatus: text('mail_status')
      .$type<'queued' | 'sent' | 'not_configured'>()
      .notNull()
      .default('queued'),
  },
  (t) => [uniqueIndex().on(t.userId, t.key), index().on(t.userId, t.createdAt)],
);

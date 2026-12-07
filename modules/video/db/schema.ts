import {
  pgTable,
  text,
  uuid,
  bigint,
  integer,
  boolean,
  jsonb,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { courses, lessons, user } from '../../../platform/db/schema';
import type { Provider } from '../settings';
export const videos = pgTable('video_assets', {
  id: uuid().defaultRandom().primaryKey(),
  lessonId: uuid('lesson_id')
    .notNull()
    .references(() => lessons.id, { onDelete: 'cascade' }),
  provider: text().$type<'local' | Provider>().notNull(),
  remote: text(),
  name: text().notNull(),
  size: bigint({ mode: 'number' }).default(0).notNull(),
  offset: bigint({ mode: 'number' }).default(0).notNull(),
  status: text().$type<'uploading' | 'queued' | 'converting' | 'ready' | 'failed'>().notNull(),
  progress: integer().default(0).notNull(),
  captions: jsonb().$type<Record<string, string>>().default({}).notNull(),
});
export const courseVideoSettings = pgTable('video_course_settings', {
  courseId: uuid('course_id')
    .primaryKey()
    .references(() => courses.id, { onDelete: 'cascade' }),
  watermark: boolean().default(false).notNull(),
});

export const resumePositions = pgTable(
  'video_resume_positions',
  {
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    seconds: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.userId] })],
);

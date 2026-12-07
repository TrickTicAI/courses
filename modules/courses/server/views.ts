import { z } from '@hono/zod-openapi';
import { block, id, locale } from './content';
import { attemptView } from './quiz-schema';
export const catalogItem = z.object({
  id,
  slug: z.string(),
  status: z.enum(['draft', 'published', 'archived']),
  title: z.string(),
  description: z.string(),
  coverId: id.nullable(),
  revision: z.int(),
});
export const syllabus = z.object({
  id,
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  coverId: id.nullable(),
  sections: z.array(
    z.object({
      id,
      title: z.string(),
      lessons: z.array(z.object({ id, title: z.string(), preview: z.boolean() })),
    }),
  ),
});
export const watch = z.record(id, z.int().min(0).max(100));
export const summary = z.object({
  completedLessons: z.int(),
  totalLessons: z.int(),
  percent: z.int(),
  completed: z.boolean(),
  resumeLessonId: id.nullable(),
});
export const libraryItem = summary.extend({
  id,
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  coverId: id.nullable(),
  lastStudiedAt: z.iso.datetime().nullable(),
  next: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('lesson'), id, title: z.string() }),
    z.object({ kind: z.literal('assignment'), id, title: z.string() }),
    z.object({ kind: z.literal('lessonQuiz'), id, title: z.string() }),
    z.object({ kind: z.literal('finalQuiz') }),
    z.object({ kind: z.literal('overview') }),
  ]),
});
export type LibraryItem = z.infer<typeof libraryItem>;
export const lessonView = z.object({
  id,
  courseId: id,
  title: z.string(),
  blocks: z.array(block),
  titleLocale: locale,
  blocksLocale: locale,
  preview: z.boolean(),
  previousId: id.nullable(),
  nextId: id.nullable(),
  watched: watch,
  completed: z.boolean(),
});
export const quizView = z.object({
  id,
  version: z.int(),
  lessonId: id.nullable(),
  title: z.string(),
  required: z.boolean(),
  passMark: z.int(),
  attemptLimit: z.int(),
  attempts: z.array(attemptView),
  questions: z.array(
    z.object({
      id,
      type: z.enum(['choice', 'multiple', 'boolean', 'short']),
      prompt: z.string(),
      options: z.array(z.object({ id, label: z.string() })),
    }),
  ),
});
export const certView = z.object({
  courseId: id,
  id,
  course: z.string(),
  school: z.string(),
  learner: z.string(),
  locale,
  issuedAt: z.iso.datetime(),
});
export const eventView = z.object({
  id,
  n: z.int(),
  courseId: id.nullable(),
  title: z.string(),
  url: z.string(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
});
export const noticeView = z.object({
  id,
  type: z.enum([
    'access',
    'certificate',
    'reminder',
    'announcement',
    'unlock',
    'reviewed',
    'reply',
  ]),
  title: z.string(),
  reference: z.string(),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
  mailStatus: z.enum(['queued', 'sent', 'not_configured']),
});
export const saved = z.object({ id, revision: z.int(), unpublishedLessons: z.array(id) });
export const versioned = z.object({ id, version: z.int() });

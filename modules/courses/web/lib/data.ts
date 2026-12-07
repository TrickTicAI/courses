import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '../../../../platform/db';
import { courses, lessons, sections } from '../../../../platform/db/schema';
import { lessonDetails, sectionDetails } from '../../db/schema';
import { readPublished, summarize } from '../../server/curriculum';
import { reject } from '../../server/common';
import type { Locale } from '../../server/content';

export async function courseIdForSlug(slug: string) {
  const [row] = await db().select({ id: courses.id }).from(courses).where(eq(courses.slug, slug));
  return row?.id ?? reject(404, 'not_found');
}

/** The published course and its learner-visible syllabus in one language. */
export async function publishedCourse(slug: string, locale: Locale) {
  const tree = await readPublished(await courseIdForSlug(slug));
  return { tree, syllabus: summarize(tree, locale) };
}

export type Syllabus = ReturnType<typeof summarize>;

/** "2 sections · 7 lessons" counts for a syllabus. */
export function counts(syllabus: Syllabus) {
  return {
    sections: syllabus.sections.length,
    lessons: syllabus.sections.reduce((n, s) => n + s.lessons.length, 0),
    previews: syllabus.sections.reduce((n, s) => n + s.lessons.filter((l) => l.preview).length, 0),
  };
}

/** Published chapters and lessons per course, in one read, for catalogue cards. */
export async function publishedCounts(courseIds: string[]) {
  const result = new Map<string, { sections: number; lessons: number }>();
  if (!courseIds.length) return result;
  const rows = await db()
    .select({
      courseId: sections.courseId,
      sections: sql<number>`count(distinct ${sections.id})::int`,
      lessons: sql<number>`count(${lessons.id})::int`,
    })
    .from(sections)
    .innerJoin(sectionDetails, and(eq(sectionDetails.sectionId, sections.id), eq(sectionDetails.status, 'published')))
    .leftJoin(lessons, eq(lessons.sectionId, sections.id))
    .leftJoin(lessonDetails, eq(lessonDetails.lessonId, lessons.id))
    .where(and(inArray(sections.courseId, courseIds), or(isNull(lessons.id), eq(lessonDetails.status, 'published'))))
    .groupBy(sections.courseId);
  for (const row of rows) result.set(row.courseId, { sections: row.sections, lessons: row.lessons });
  return result;
}

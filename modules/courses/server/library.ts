import { outstandingTasks } from '../../assignments';
import { and, eq, inArray, notExists, sql } from 'drizzle-orm';
import { courses, enrolments, lessons, sections } from '../../../platform/db/schema';
import {
  attempts,
  courseDetails,
  lessonDetails,
  progress,
  quizzes,
  sectionDetails,
} from '../db/schema';
import { learnerProgress } from '../shared/learner-progress';
import { activeGrant } from './access-filter';
import { readSnapshot } from './common';
import { courseText, type Locale } from './content';
import type { LibraryItem } from './views';

function nextActivity(
  lesson: { id: string; title: string } | undefined,
  lessonQuiz: { id: string; title: string } | undefined,
  needsFinal: boolean,
  assignment: boolean,
): LibraryItem['next'] {
  if (lesson) return { kind: 'lesson', id: lesson.id, title: lesson.title };
  if (lessonQuiz)
    return {
      kind: assignment ? 'assignment' : 'lessonQuiz',
      id: lessonQuiz.id,
      title: lessonQuiz.title,
    };
  if (needsFinal) return { kind: 'finalQuiz' };
  return { kind: 'overview' };
}

/** Three reads at one revision, regardless of the number of enrolled courses. */
export function myCourses(userId: string, lang: Locale, courseId?: string): Promise<LibraryItem[]> {
  return readSnapshot(async (tx) => {
    const rows = await tx
      .select({
        id: courses.id,
        slug: courses.slug,
        title: courses.title,
        coverId: courses.coverId,
        translations: courseDetails.translations,
        defaultLocale: courseDetails.defaultLocale,
      })
      .from(enrolments)
      .innerJoin(courses, eq(courses.id, enrolments.courseId))
      .leftJoin(courseDetails, eq(courseDetails.courseId, courses.id))
      .where(
        and(
          eq(enrolments.userId, userId),
          activeGrant(),
          eq(courses.status, 'published'),
          courseId ? eq(courses.id, courseId) : undefined,
        ),
      )
      .orderBy(courses.title, courses.id);
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    // The base lesson title is always saved in the course's default language.
    const syllabus = await tx
      .select({
        courseId: sections.courseId,
        id: lessons.id,
        title: sql<string>`coalesce(${lessonDetails.translations} -> ${lang}::text ->> 'title', ${lessons.title})`,
        completedAt: progress.completedAt,
        lastAt: progress.lastAt,
      })
      .from(sections)
      .innerJoin(sectionDetails, eq(sections.id, sectionDetails.sectionId))
      .innerJoin(lessons, eq(sections.id, lessons.sectionId))
      .innerJoin(lessonDetails, eq(lessons.id, lessonDetails.lessonId))
      .leftJoin(progress, and(eq(progress.lessonId, lessons.id), eq(progress.userId, userId)))
      .where(
        and(
          inArray(sections.courseId, ids),
          eq(sectionDetails.status, 'published'),
          eq(lessonDetails.status, 'published'),
        ),
      )
      .orderBy(sections.courseId, sections.position, lessons.position);
    const remaining = await tx
      .select({ courseId: quizzes.courseId, lessonId: quizzes.lessonId })
      .from(quizzes)
      .where(
        and(
          inArray(quizzes.courseId, ids),
          sql`${quizzes.content} ->> 'required' = 'true'`,
          notExists(
            tx
              .select({ id: attempts.id })
              .from(attempts)
              .where(
                and(
                  eq(attempts.quizId, quizzes.id),
                  eq(attempts.userId, userId),
                  eq(attempts.version, quizzes.version),
                  eq(attempts.passed, true),
                ),
              ),
          ),
        ),
      );
    const byCourse = new Map(
      rows.map((row) => [
        row.id,
        {
          lessons: [] as typeof syllabus,
          outstanding: new Set<string | null>(),
          assignments: new Set<string>(),
        },
      ]),
    );
    for (const lesson of syllabus) byCourse.get(lesson.courseId)!.lessons.push(lesson);
    for (const task of await outstandingTasks(tx, userId, ids)) {
      const group = byCourse.get(task.courseId)!;
      group.outstanding.add(task.lessonId);
      group.assignments.add(task.lessonId);
    }
    for (const quiz of remaining) byCourse.get(quiz.courseId)!.outstanding.add(quiz.lessonId);
    return rows.map((row): LibraryItem => {
      const group = byCourse.get(row.id)!;
      const { summary, lastStudiedAt, resume, lessonQuiz } = learnerProgress(
        group.lessons,
        group.outstanding,
      );
      const copy = row.translations
        ? courseText(row.translations, lang, row.defaultLocale ?? 'en')
        : { title: row.title, description: '' };
      const next = nextActivity(
        resume,
        lessonQuiz,
        summary.totalLessons > 0 && group.outstanding.has(null),
        !!lessonQuiz && group.assignments.has(lessonQuiz.id),
      );
      return {
        id: row.id,
        slug: row.slug,
        coverId: row.coverId,
        ...copy,
        ...summary,
        lastStudiedAt,
        next,
      };
    });
  });
}

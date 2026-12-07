import { assertReleased, scheduleLearner } from '../../release-rules';
import { outstandingTasks } from '../../assignments';
import { emitEvent } from '../../webhooks';
import { and, eq, inArray } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses, lessons, sections, user } from '../../../platform/db/schema';
import {
  lessonDetails,
  sectionDetails,
  activity,
  progress,
  quizzes,
  attempts,
  certificates,
} from '../db/schema';
import { courseText, lessonText, type Locale, type Curriculum } from './content';
import { activeEnrolments, hasCourseAccess } from './access-filter';
import { readPublished, publicSections, courseForLesson, readCurriculum } from './curriculum';
import { requireValue, reject, lockCourse, siteSetting, readSnapshot, type Reader } from './common';
import { notify } from './notices';

import { learnerProgress } from '../shared/learner-progress';

export function visibleLesson(tree: Curriculum, id: string) {
  return requireValue(
    publicSections(tree)
      .flatMap((s) => s.lessons)
      .find((l) => l.id === id),
  );
}
export async function authorizeLessonVideo(
  lessonId: string,
  src: string,
  viewer?: { id: string; role?: string | null },
) {
  if (viewer?.role === 'owner' || viewer?.role === 'admin')
    return { courseId: await courseForLesson(db(), lessonId), preview: false };
  return readSnapshot(async (tx) => {
    const [lesson] = await tx
      .select({
        courseId: courses.id,
        preview: lessonDetails.preview,
        translations: lessonDetails.translations,
      })
      .from(lessonDetails)
      .innerJoin(lessons, eq(lessons.id, lessonDetails.lessonId))
      .innerJoin(sections, eq(sections.id, lessons.sectionId))
      .innerJoin(sectionDetails, eq(sectionDetails.sectionId, sections.id))
      .innerJoin(courses, eq(courses.id, sections.courseId))
      .where(
        and(
          eq(lessons.id, lessonId),
          eq(courses.status, 'published'),
          eq(sectionDetails.status, 'published'),
          eq(lessonDetails.status, 'published'),
        ),
      );
    requireValue(lesson);
    if (
      !Object.values(lesson.translations).some((copy) =>
        copy?.blocks?.some((b) => b.type === 'video' && b.src === src),
      )
    )
      reject(404, 'not_found');
    if (!lesson.preview && !(viewer && (await hasCourseAccess(viewer.id, lesson.courseId, tx))))
      reject(403, 'access_required');
    await assertReleased(tx, await readPublished(lesson.courseId, tx), lessonId, viewer?.id);
    return { courseId: lesson.courseId, preview: lesson.preview };
  });
}
export async function getLesson(
  id: string,
  userId: string | undefined,
  lang: Locale,
  role?: string | null,
) {
  return readSnapshot(async (tx) => {
    const tree = await readPublished(await courseForLesson(tx, id), tx);
    const lesson = visibleLesson(tree, id);
    const adminPreview = role === 'owner' || role === 'admin';
    if (
      !adminPreview &&
      !lesson.preview &&
      !(userId && (await hasCourseAccess(userId, tree.id, tx)))
    )
      reject(userId ? 403 : 401, userId ? 'access_required' : 'unauthenticated');
    if (!adminPreview) await assertReleased(tx, tree, id, userId);
    const outline = publicSections(tree).flatMap((s) => s.lessons);
    const index = outline.findIndex((l) => l.id === id);
    const [record] = userId
      ? await tx
          .select()
          .from(progress)
          .where(and(eq(progress.userId, userId), eq(progress.lessonId, id)))
      : [];
    return {
      id,
      courseId: tree.id,
      ...lessonText(lesson.translations, lang, tree.defaultLocale),
      preview: lesson.preview,
      previousId: outline[index - 1]?.id ?? null,
      nextId: outline[index + 1]?.id ?? null,
      watched: record?.watched ?? {},
      completed: !!record?.completedAt,
    };
  });
}
export async function passedQuizIds(reader: Reader, userId: string, courseId: string) {
  const rows = await reader
    .select({ id: quizzes.id })
    .from(attempts)
    .innerJoin(quizzes, eq(quizzes.id, attempts.quizId))
    .where(
      and(
        eq(attempts.userId, userId),
        eq(attempts.passed, true),
        eq(attempts.version, quizzes.version),
        eq(quizzes.courseId, courseId),
      ),
    );
  return new Set(rows.map((r) => r.id));
}
async function lessonRecords(reader: Reader, userId: string, ids: string[]) {
  return ids.length
    ? await reader
        .select()
        .from(progress)
        .where(and(eq(progress.userId, userId), inArray(progress.lessonId, ids)))
    : [];
}
export async function progressOutline(userId: string, courseId: string) {
  return readSnapshot(async (tx) => {
    const tree = await readPublished(courseId, tx);
    if (!(await hasCourseAccess(userId, courseId, tx))) reject(403, 'access_required');
    const ids = publicSections(tree).flatMap((s) => s.lessons.map((l) => l.id));
    const rows = await lessonRecords(tx, userId, ids);
    const records = new Map(rows.map((r) => [r.lessonId, r]));
    return ids.map((lessonId) => {
      const record = records.get(lessonId);
      return {
        lessonId,
        completed: !!record?.completedAt,
        watched: record?.watched ?? {},
        lastAt: record?.lastAt.toISOString() ?? null,
      };
    });
  });
}
async function summary(reader: Reader, userId: string, tree: Curriculum) {
  const lessons = publicSections(tree).flatMap((s) => s.lessons);
  const ids = lessons.map((l) => l.id);
  const rows = await lessonRecords(reader, userId, ids);
  const records = new Map(rows.map((r) => [r.lessonId, r]));
  const qs = await reader.select().from(quizzes).where(eq(quizzes.courseId, tree.id));
  const passed = await passedQuizIds(reader, userId, tree.id);
  const outstanding = new Set(
    qs.filter((q) => q.content.required && !passed.has(q.id)).map((q) => q.lessonId),
  );
  for (const task of await outstandingTasks(reader, userId, [tree.id]))
    outstanding.add(task.lessonId);
  return learnerProgress(
    ids.map((id) => ({
      id,
      completedAt: records.get(id)?.completedAt ?? null,
      lastAt: records.get(id)?.lastAt ?? null,
    })),
    outstanding,
  ).summary;
}
export async function getCourseProgress(userId: string, courseId: string) {
  return summary(db(), userId, await readCurriculum(db(), courseId));
}
export async function getCourseProgressRows(courseId: string) {
  const reader = db(),
    tree = await readCurriculum(reader, courseId);
  const result = [];
  for (const userId of await activeEnrolments(reader, courseId))
    result.push({ userId, ...(await summary(reader, userId, tree)) });
  return result;
}
export async function finishIfEligible(
  tx: Transaction,
  userId: string,
  tree: Curriculum,
  lang: Locale,
) {
  const result = await summary(tx, userId, tree);
  if (result.completed) {
    const [learner] = await tx.select({ name: user.name }).from(user).where(eq(user.id, userId));
    const course = courseText(tree.translations, lang, tree.defaultLocale).title;
    const [record] = await tx
      .insert(certificates)
      .values({
        courseId: tree.id,
        userId,
        learner: learner.name,
        course,
        school: await siteSetting(tx, 'site.name'),
        color: await siteSetting(tx, 'site.brandColor'),
        locale: lang,
      })
      .onConflictDoNothing()
      .returning({ id: certificates.id });
    if (record) {
      await emitEvent(tx, 'course.completed', { courseId: tree.id, userId });
      await notify(tx, {
        userId,
        type: 'certificate',
        key: 'certificate:' + record.id,
        reference: record.id,
        titles: { [lang]: course },
        locale: lang,
      });
    }
  }
  return result;
}
export async function requireLearning(tx: Transaction, userId: string, courseId: string) {
  await lockCourse(tx, courseId);
  const tree = await readPublished(courseId, tx);
  if (!(await hasCourseAccess(userId, courseId, tx))) reject(403, 'access_required');
  return tree;
}
export async function recordProgress(
  userId: string,
  lessonId: string,
  input: { complete?: boolean; video?: { id: string; percent: number } },
  lang: Locale,
) {
  return db().transaction(async (tx) => {
    const tree = await requireLearning(tx, userId, await courseForLesson(tx, lessonId));
    const lesson = visibleLesson(tree, lessonId);
    await assertReleased(tx, tree, lessonId, userId);
    const match = and(eq(progress.userId, userId), eq(progress.lessonId, lessonId));
    const [previous] = await tx.select().from(progress).where(match);
    const watched = { ...previous?.watched };
    const videos = lesson.translations[tree.defaultLocale]!.blocks!.filter(
      (b) => b.type === 'video',
    );
    if (input.video) {
      if (!videos.some((v) => v.id === input.video!.id)) reject(400, 'unknown_video');
      watched[input.video.id] = Math.max(watched[input.video.id] ?? 0, input.video.percent);
    }
    const watchedAll = videos.every((v) => (watched[v.id] ?? 0) >= 90);
    const required = (await tx.select().from(quizzes).where(eq(quizzes.lessonId, lessonId))).filter(
      (q) => q.content.required,
    );
    const passed = await passedQuizIds(tx, userId, tree.id);
    const ready = watchedAll && required.every((q) => passed.has(q.id));
    if (input.complete && !previous?.completedAt && !ready) reject(409, 'completion_requirements');
    const now = new Date(),
      completedAt =
        previous?.completedAt ?? (ready && (input.complete || input.video) ? now : null);
    const values = { lastAt: now, completedAt, watched };
    await tx
      .insert(progress)
      .values({ userId, lessonId, ...values })
      .onConflictDoUpdate({ target: [progress.userId, progress.lessonId], set: values });
    if (completedAt && !previous?.completedAt) await scheduleLearner(tx, tree.id, userId);
    await tx.insert(activity).values({ userId, courseId: tree.id });
    return {
      completed: !!completedAt,
      watched,
      course: await finishIfEligible(tx, userId, tree, lang),
    };
  });
}
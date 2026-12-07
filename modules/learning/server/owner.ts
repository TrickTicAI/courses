import { and, count, countDistinct, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses, enrolments, lessons as lessonRows, sections, user } from '../../../platform/db/schema';
import { activeGrant, progress, readCurriculum } from '../../courses';
import { submissionsFor } from '../../assignments';
import { listGroups, groupRoster, groupGrants } from '../../groups';
import type { Reader } from './access';

/** Read-only figures for the owner's teaching screens: no writes, no schema of their own. */

/** Each course's state, cover, lesson count and active learners. */
export async function courseFacts(ids: string[], reader: Reader = db()) {
  if (!ids.length) return new Map<string, { status: string; coverId: string | null; learners: number }>();
  const [rows, learners] = await Promise.all([
    reader.select({ id: courses.id, status: courses.status, coverId: courses.coverId }).from(courses).where(inArray(courses.id, ids)),
    reader
      .select({ courseId: enrolments.courseId, n: count() })
      .from(enrolments)
      .where(and(inArray(enrolments.courseId, ids), activeGrant()))
      .groupBy(enrolments.courseId),
  ]);
  const byCourse = new Map(learners.map((l) => [l.courseId, l.n]));
  return new Map(rows.map((r) => [r.id, { status: r.status, coverId: r.coverId, learners: byCourse.get(r.id) ?? 0 }]));
}

/** How many different people learn in any of these courses (that joined since `since`, when given). */
export async function learnerCount(ids: string[], reader: Reader = db(), since?: Date) {
  if (!ids.length) return 0;
  const [row] = await reader
    .select({ n: countDistinct(enrolments.userId) })
    .from(enrolments)
    .where(and(inArray(enrolments.courseId, ids), activeGrant(), since ? gte(enrolments.createdAt, since) : undefined));
  return row?.n ?? 0;
}

/** The latest submission per learner and lesson that still waits for a review, counted per course. */
export function awaitingReview(rows: { userId: string; lessonId: string; state: string }[]) {
  const seen = new Set<string>();
  const waiting: typeof rows = [];
  for (const r of rows) {
    const key = r.userId + r.lessonId;
    if (seen.has(key)) continue;
    seen.add(key);
    if (r.state === 'pending') waiting.push(r);
  }
  return waiting;
}

/** Lessons per course, and how many submissions wait for a review in each. */
export async function teachingLoad(ids: string[], reader: Reader = db()) {
  const trees = await Promise.all(ids.map((id) => readCurriculum(reader, id)));
  const lessonCourse = new Map<string, string>();
  const lessons = new Map<string, number>();
  const drafts = new Map<string, number>();
  for (const tree of trees) {
    const all = tree.sections.flatMap((s) => s.lessons);
    lessons.set(tree.id, all.length);
    for (const l of all) lessonCourse.set(l.id, tree.id);
    const hidden = tree.sections.reduce(
      (n, s) => n + s.lessons.filter((l) => s.status === 'draft' || l.status === 'draft').length,
      0,
    );
    if (tree.status === 'published' && hidden) drafts.set(tree.id, hidden);
  }
  const pending = new Map<string, number>();
  for (const r of awaitingReview(await submissionsFor(reader, [...lessonCourse.keys()]))) {
    const course = lessonCourse.get(r.lessonId)!;
    pending.set(course, (pending.get(course) ?? 0) + 1);
  }
  return { lessons, pending, drafts };
}

/** People's e-mail addresses, for the rows that show a person. */
export async function emails(ids: string[], reader: Reader = db()) {
  if (!ids.length) return new Map<string, string>();
  const rows = await reader.select({ id: user.id, email: user.email }).from(user).where(inArray(user.id, ids));
  return new Map(rows.map((r) => [r.id, r.email]));
}

/** Active learners of one course with the day they joined. */
export function courseLearners(courseId: string, reader: Reader = db()) {
  return reader
    .select({ id: user.id, name: user.name, email: user.email, joined: enrolments.createdAt })
    .from(enrolments)
    .innerJoin(user, eq(user.id, enrolments.userId))
    .where(and(eq(enrolments.courseId, courseId), activeGrant()))
    .orderBy(user.name);
}

/** Every group with its members and the courses it opens. */
export async function groupsOverview(reader: Reader = db()) {
  const groups = await listGroups(reader);
  return Promise.all(
    groups.map(async (g) => ({ ...g, members: await groupRoster(reader, g.id), grants: await groupGrants(reader, g.id) })),
  );
}

/**
 * Per course: how far its active learners got on average (finished lessons over all lessons, 0-100)
 * and how many joined since `since`. Read-only.
 */
export async function courseMomentum(ids: string[], since: Date, reader: Reader = db()) {
  // progress: the share of this course's lessons its active learners finished, out of every lesson
  // every one of them could finish (finished ÷ learners × lessons). done and slots let a page add
  // courses up with the same definition.
  const result = new Map<string, { progress: number; joined: number; done: number; slots: number }>();
  if (!ids.length) return result;
  const [finished, totals, joined] = await Promise.all([
    reader
      .select({ courseId: sections.courseId, n: count() })
      .from(progress)
      .innerJoin(lessonRows, eq(lessonRows.id, progress.lessonId))
      .innerJoin(sections, eq(sections.id, lessonRows.sectionId))
      .innerJoin(enrolments, and(eq(enrolments.courseId, sections.courseId), eq(enrolments.userId, progress.userId)))
      .where(and(inArray(sections.courseId, ids), isNotNull(progress.completedAt), activeGrant()))
      .groupBy(sections.courseId),
    reader
      .select({ courseId: sections.courseId, n: count() })
      .from(lessonRows)
      .innerJoin(sections, eq(sections.id, lessonRows.sectionId))
      .where(inArray(sections.courseId, ids))
      .groupBy(sections.courseId),
    reader
      .select({
        courseId: enrolments.courseId,
        all: count(),
        recent: sql<number>`count(*) filter (where ${gte(enrolments.createdAt, since)})`.mapWith(Number),
      })
      .from(enrolments)
      .where(and(inArray(enrolments.courseId, ids), activeGrant()))
      .groupBy(enrolments.courseId),
  ]);
  const done = new Map(finished.map((r) => [r.courseId, r.n]));
  const size = new Map(totals.map((r) => [r.courseId, r.n]));
  for (const id of ids) {
    const people = joined.find((r) => r.courseId === id);
    const slots = (people?.all ?? 0) * (size.get(id) ?? 0);
    result.set(id, {
      progress: slots ? Math.round(((done.get(id) ?? 0) * 100) / slots) : 0,
      joined: people?.recent ?? 0,
      done: done.get(id) ?? 0,
      slots,
    });
  }
  return result;
}

/** Per lesson of one course: how many of its active learners finished it. Read-only. */
export async function lessonFinishers(courseId: string, reader: Reader = db()) {
  const rows = await reader
    .select({ lessonId: progress.lessonId, n: count() })
    .from(progress)
    .innerJoin(lessonRows, eq(lessonRows.id, progress.lessonId))
    .innerJoin(sections, eq(sections.id, lessonRows.sectionId))
    .innerJoin(enrolments, and(eq(enrolments.courseId, sections.courseId), eq(enrolments.userId, progress.userId)))
    .where(and(eq(sections.courseId, courseId), isNotNull(progress.completedAt), activeGrant()))
    .groupBy(progress.lessonId);
  return new Map(rows.map((r) => [r.lessonId, r.n]));
}

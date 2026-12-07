import { groupMembers } from '../../groups';
import { sql, type SQLWrapper } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { enrolments, courses, lessons, sections } from '../../../platform/db/schema';
import { activity, progress, certificates } from '../db/schema';

export async function getLearningMetrics({
  from,
  to,
  courseId,
  groupId,
}: {
  from: Date;
  to: Date;
  courseId?: string;
  groupId?: string;
}) {
  if (!(from < to)) throw Error('Invalid period');
  const range = (col: SQLWrapper) =>
    sql`${col} >= ${from.toISOString()}::timestamptz AND ${col} < ${to.toISOString()}::timestamptz`;
  const member = (col: SQLWrapper) =>
    groupId
      ? sql`AND ${col} IN (SELECT ${groupMembers.userId} FROM ${groupMembers} WHERE ${groupMembers.groupId}=${groupId})`
      : sql.empty();
  const filter = courseId ? sql`WHERE ${courses.id} = ${courseId}` : sql.empty();
  const byCourse = await db().execute<{
    courseId: string;
    title: string;
    enrolments: number;
    activeLearners: number;
    completions: number;
    cohortCompleted: number;
  }>(sql`
 SELECT ${courses.id} AS "courseId", ${courses.title} AS title,
 (SELECT count(*)::int FROM ${enrolments} WHERE ${enrolments.courseId}=${courses.id} ${member(enrolments.userId)} AND ${range(enrolments.createdAt)}) AS enrolments,
 (SELECT count(DISTINCT ${activity.userId})::int FROM ${activity} WHERE ${activity.courseId}=${courses.id} ${member(activity.userId)} AND ${range(activity.createdAt)}) AS "activeLearners",
 (SELECT count(*)::int FROM ${certificates} WHERE ${certificates.courseId}=${courses.id} ${member(certificates.userId)} AND ${range(certificates.createdAt)}) AS completions,
 (SELECT count(*)::int FROM ${enrolments} JOIN ${certificates} ON ${certificates.courseId}=${enrolments.courseId} AND ${certificates.userId}=${enrolments.userId}
 WHERE ${enrolments.courseId}=${courses.id} ${member(enrolments.userId)} AND ${range(enrolments.createdAt)} AND ${certificates.createdAt} < ${to.toISOString()}::timestamptz) AS "cohortCompleted"
 FROM ${courses} ${filter} ORDER BY ${courses.id}`);
  const byLesson = await db().execute<{
    courseId: string;
    lessonId: string;
    title: string;
    sectionPosition: number;
    lessonPosition: number;
    reached: number;
    cohortCompleted: number;
    completed: number;
  }>(sql`
 SELECT ${courses.id} AS "courseId", ${lessons.id} AS "lessonId", ${lessons.title} AS title,
 ${sections.position} AS "sectionPosition", ${lessons.position} AS "lessonPosition",
 count(${progress.userId}) FILTER (WHERE ${range(progress.firstAt)})::int AS reached,
 count(${progress.userId}) FILTER (WHERE ${range(progress.completedAt)})::int AS completed,
 count(${progress.userId}) FILTER (WHERE ${range(progress.firstAt)} AND ${progress.completedAt} < ${to.toISOString()}::timestamptz)::int AS "cohortCompleted"
 FROM ${courses} JOIN ${sections} ON ${sections.courseId}=${courses.id}
 JOIN ${lessons} ON ${lessons.sectionId}=${sections.id} LEFT JOIN ${progress} ON ${progress.lessonId}=${lessons.id} ${member(progress.userId)}
 ${filter} GROUP BY ${courses.id},${sections.id},${lessons.id} ORDER BY ${courses.id},${sections.position},${lessons.position}`);
  const active = await db().execute<{
    n: number;
  }>(sql`SELECT count(DISTINCT ${activity.userId})::int AS n FROM ${activity}
 WHERE ${range(activity.createdAt)} ${member(activity.userId)} ${courseId ? sql`AND ${activity.courseId} = ${courseId}` : sql.empty()}`);
  return {
    courses: byCourse.rows,
    lessons: byLesson.rows,
    activeLearners: active.rows[0].n,
    enrolments: byCourse.rows.reduce((n, r) => n + r.enrolments, 0),
    completions: byCourse.rows.reduce((n, r) => n + r.completions, 0),
  };
}

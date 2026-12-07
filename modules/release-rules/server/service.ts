import { and, eq, inArray } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { type Transaction } from '../../../platform/db';
import { enrolments } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { cohortStarts } from '../../groups';
import {
  activeGrant,
  grants,
  passedQuizIds,
  progress,
  quizzes,
  readCurriculum,
  type Curriculum,
} from '../../courses';
import { requireTeacher, type Reader } from '../../learning';
import { rules } from '../db/schema';
import { scheduleCourse } from './delivery';

export const ruleInput = z
  .object({
    target: z.enum(['section', 'lesson']),
    targetId: z.uuid(),
    opensAt: z.iso.datetime({ offset: true }).nullable(),
    afterDays: z.int().min(0).max(3650).nullable(),
    requiredLessons: z.array(z.uuid()).max(500),
    requiredQuiz: z.uuid().nullable(),
  })
  .refine((r) => !r.opensAt || r.afterDays === null);
export function courseRules(reader: Reader, courseId: string) {
  return reader.select().from(rules).where(eq(rules.courseId, courseId));
}
export async function saveRule(
  tx: Transaction,
  actor: string,
  courseId: string,
  input: z.output<typeof ruleInput>,
) {
  const r = ruleInput.parse(input);
  await requireTeacher(tx, actor, courseId);
  const tree = await readCurriculum(tx, courseId);
  const order: string[] = [];
  let prior: Set<string> | undefined;
  for (const section of tree.sections) {
    if (r.target === 'section' && r.targetId === section.id) prior = new Set(order);
    for (const lesson of section.lessons) {
      if (r.target === 'lesson' && r.targetId === lesson.id) prior = new Set(order);
      order.push(lesson.id);
    }
  }
  if (!prior || r.requiredLessons.some((id) => !prior.has(id)))
    throw new ApiProblem(400, 'invalid_input');
  if (r.requiredQuiz) {
    const [quiz] = await tx
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, r.requiredQuiz), eq(quizzes.courseId, courseId)));
    if (!quiz || (quiz.lessonId && !prior.has(quiz.lessonId)))
      throw new ApiProblem(400, 'invalid_input');
  }
  const column = r.target === 'section' ? rules.sectionId : rules.lessonId;
  await tx.delete(rules).where(and(eq(rules.courseId, courseId), eq(column, r.targetId)));
  if (!r.opensAt && r.afterDays === null && !r.requiredLessons.length && !r.requiredQuiz) return;
  await tx
    .insert(rules)
    .values({
      courseId,
      sectionId: r.target === 'section' ? r.targetId : null,
      lessonId: r.target === 'lesson' ? r.targetId : null,
      opensAt: r.opensAt ? new Date(r.opensAt) : null,
      afterDays: r.afterDays,
      requiredLessons: r.requiredLessons,
      requiredQuiz: r.requiredQuiz,
    });
  await scheduleCourse(tx, courseId);
}
export type ReleaseStatus = {
  opensAt: Date | null;
  needsAccess: boolean;
  lessons: string[];
  quizzes: string[];
  locked: boolean;
};
async function anchor(reader: Reader, userId: string, courseId: string) {
  const [enrolment] = await reader
    .select()
    .from(enrolments)
    .where(and(eq(enrolments.userId, userId), eq(enrolments.courseId, courseId), activeGrant()));
  if (!enrolment) return null;
  const sources = await reader
    .select()
    .from(grants)
    .where(
      and(eq(grants.userId, userId), eq(grants.courseId, courseId), eq(grants.revoked, false)),
    );
  if (!sources.length || enrolment.source !== 'courses:managed') return enrolment.createdAt;
  const cohorts = await cohortStarts(reader, userId, courseId);
  const starts = new Map(cohorts.map((g) => ['group:' + g.groupId, g.startsAt]));
  const dates = sources
    .filter((s) => !s.expiresAt || +s.expiresAt > Date.now())
    .map((s) => starts.get(s.source) ?? s.gainedAt ?? enrolment.createdAt);
  return dates.length ? new Date(Math.min(...dates.map((d) => +d))) : null;
}
/** Resolve inherited and lesson rules together against the same learner snapshot. */
export async function releaseStatuses(
  reader: Reader,
  tree: Curriculum,
  userId?: string,
  now = new Date(),
) {
  const configured = await courseRules(reader, tree.id);
  const statuses = new Map<string, ReleaseStatus>();
  if (!configured.length) return statuses;
  const required = [...new Set(configured.flatMap((r) => r.requiredLessons))];
  const [records, passed, start] = await Promise.all([
    userId && required.length
      ? reader
          .select({ id: progress.lessonId, done: progress.completedAt })
          .from(progress)
          .where(and(eq(progress.userId, userId), inArray(progress.lessonId, required)))
      : [],
    userId && configured.some((r) => r.requiredQuiz)
      ? passedQuizIds(reader, userId, tree.id)
      : new Set<string>(),
    userId && configured.some((r) => r.afterDays !== null) ? anchor(reader, userId, tree.id) : null,
  ]);
  const complete = new Set(records.filter((r) => r.done).map((r) => r.id));
  const sections = new Map(configured.filter((r) => r.sectionId).map((r) => [r.sectionId, r]));
  const lessons = new Map(configured.filter((r) => r.lessonId).map((r) => [r.lessonId, r]));
  for (const section of tree.sections)
    for (const lesson of section.lessons) {
      const matching = [sections.get(section.id), lessons.get(lesson.id)].filter((r) => !!r);
      if (!matching.length) continue;
      const deadlines = matching.flatMap((r) =>
        r.opensAt
          ? [+r.opensAt]
          : r.afterDays !== null && start
            ? [+start + r.afterDays * 86400000]
            : [],
      );
      const opensAt = deadlines.length ? new Date(Math.max(...deadlines)) : null;
      const missing = [
        ...new Set(matching.flatMap((r) => r.requiredLessons).filter((id) => !complete.has(id))),
      ];
      const quizzes = [
        ...new Set(
          matching.flatMap((r) =>
            r.requiredQuiz && !passed.has(r.requiredQuiz) ? [r.requiredQuiz] : [],
          ),
        ),
      ];
      const needsAccess = !start && matching.some((r) => r.afterDays !== null);
      statuses.set(lesson.id, {
        opensAt,
        needsAccess,
        lessons: missing,
        quizzes,
        locked: needsAccess || !!(opensAt && opensAt > now) || !!missing.length || !!quizzes.length,
      });
    }
  return statuses;
}
export async function assertReleased(
  reader: Reader,
  tree: Curriculum,
  lessonId: string,
  userId?: string,
) {
  if ((await releaseStatuses(reader, tree, userId)).get(lessonId)?.locked) {
    throw new HTTPException(403, { message: 'lesson_locked' });
  }
}
export async function quizChoices(reader: Reader, courseId: string) {
  return reader
    .select({ id: quizzes.id, lessonId: quizzes.lessonId, content: quizzes.content })
    .from(quizzes)
    .where(eq(quizzes.courseId, courseId));
}

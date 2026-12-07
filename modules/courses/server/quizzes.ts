import { releaseStatuses, assertReleased, scheduleLearner } from '../../release-rules';
import { z } from '@hono/zod-openapi';
import { and, eq, desc } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { attempts, quizzes, activity } from '../db/schema';
import { localized, type Locale } from './content';
import { lockCourse, requireValue, reject } from './common';
import { courseForLesson, readCurriculum, readPublished, publicSections } from './curriculum';
import { requireLearning, finishIfEligible, visibleLesson } from './learning';
import { hasCourseAccess } from './access-filter';
import { score, answers, quizInput, type QuizInput } from './quiz-schema';
export { attemptView } from './quiz-schema';
const viewAttempt = (a: typeof attempts.$inferSelect) => ({
  id: a.id,
  correct: a.correct,
  total: a.total,
  score: a.score,
  passed: a.passed,
  version: a.version,
  createdAt: a.createdAt.toISOString(),
});
export function saveQuiz(
  input: QuizInput,
  update?: { id: string; version: number },
  draftOnly = false,
  revision?: number,
) {
  return db().transaction(async (tx) => {
    const course = await lockCourse(tx, input.courseId);
    if (draftOnly && course.status !== 'draft') reject(409, 'draft_required');
    if (revision !== undefined && (await readCurriculum(tx, input.courseId)).revision !== revision)
      reject(409, 'stale_revision');
    if (input.lessonId && (await courseForLesson(tx, input.lessonId)) !== input.courseId)
      reject(400, 'lesson_mismatch');
    const values = {
      content: quizInput.parse(input),
      courseId: input.courseId,
      lessonId: input.lessonId,
    };
    if (update) {
      const [row] = await tx
        .update(quizzes)
        .set({ ...values, version: update.version + 1 })
        .where(
          and(
            eq(quizzes.id, update.id),
            eq(quizzes.version, update.version),
            eq(quizzes.courseId, input.courseId),
          ),
        )
        .returning();
      if (!row) reject(409, 'stale_version');
      return { id: row.id, version: row.version };
    }
    const [row] = await tx
      .insert(quizzes)
      .values({ ...values, version: 1 })
      .returning();
    return { id: row.id, version: 1 };
  });
}
export async function adminQuizzes(courseId: string) {
  return (
    await db().select().from(quizzes).where(eq(quizzes.courseId, courseId)).orderBy(quizzes.id)
  ).map((q) => ({ id: q.id, version: q.version, ...q.content }));
}
export function deleteQuiz(id: string, version: number) {
  return db().transaction(async (tx) => {
    const [q] = await tx.select().from(quizzes).where(eq(quizzes.id, id));
    await lockCourse(tx, requireValue(q).courseId);
    if (
      !(
        await tx
          .delete(quizzes)
          .where(and(eq(quizzes.id, id), eq(quizzes.version, version)))
          .returning({ id: quizzes.id })
      ).length
    )
      reject(409, 'stale_version');
  });
}
export async function learnerQuizzes(courseId: string, userId: string, lang: Locale) {
  const tree = await readPublished(courseId);
  if (!(await hasCourseAccess(userId, courseId))) reject(403, 'access_required');
  const states = await releaseStatuses(db(), tree, userId);
  const ids = new Set(publicSections(tree).flatMap((s) => s.lessons.map((l) => l.id)));
  const qs = (await adminQuizzes(courseId)).filter(
    (q) => !q.lessonId || (ids.has(q.lessonId) && !states.get(q.lessonId)?.locked),
  );
  const result = [];
  for (const q of qs) {
    const history = await db()
      .select()
      .from(attempts)
      .where(and(eq(attempts.userId, userId), eq(attempts.quizId, q.id)))
      .orderBy(desc(attempts.createdAt));
    result.push({
      id: q.id,
      version: q.version,
      lessonId: q.lessonId,
      title: localized(q.titles, lang, tree.defaultLocale)!,
      required: q.required,
      passMark: q.passMark,
      attemptLimit: q.attemptLimit,
      attempts: history.map(viewAttempt),
      questions: q.questions.map((item) => ({
        id: item.id,
        type: item.type,
        prompt: localized(item.prompt, lang, tree.defaultLocale)!,
        options:
          'options' in item
            ? item.options.map((o) => ({
                id: o.id,
                label: localized(o.label, lang, tree.defaultLocale)!,
              }))
            : [],
      })),
    });
  }
  return result;
}
export function submitQuiz(
  userId: string,
  id: string,
  input: { requestId: string; version: number; answers: z.infer<typeof answers> },
  lang: Locale,
) {
  return db().transaction(async (tx) => {
    const [identity] = await tx
      .select({ courseId: quizzes.courseId })
      .from(quizzes)
      .where(eq(quizzes.id, id));
    const tree = await requireLearning(tx, userId, requireValue(identity).courseId);
    const [q] = await tx.select().from(quizzes).where(eq(quizzes.id, id));
    requireValue(q);
    if (q.lessonId) {
      visibleLesson(tree, q.lessonId);
      await assertReleased(tx, tree, q.lessonId, userId);
    }
    const history = await tx
      .select()
      .from(attempts)
      .where(and(eq(attempts.userId, userId), eq(attempts.quizId, id)));
    const previous = history.find((a) => a.requestId === input.requestId);
    if (previous) return viewAttempt(previous);
    if (q.version !== input.version) reject(409, 'stale_version');
    if (history.filter((a) => a.version === q.version).length >= q.content.attemptLimit)
      reject(409, 'attempt_limit');
    if (
      Object.keys(input.answers).some(
        (id) => !q.content.questions.some((question) => question.id === id),
      )
    )
      reject(400, 'unknown_question');
    const graded = score(q.content.questions, input.answers);
    const [result] = await tx
      .insert(attempts)
      .values({
        userId,
        quizId: id,
        requestId: input.requestId,
        version: q.version,
        ...graded,
        passed: graded.score >= q.content.passMark,
      })
      .returning();
    await tx.insert(activity).values({ userId, courseId: tree.id });
    if (result.passed) await scheduleLearner(tx, tree.id, userId);
    await finishIfEligible(tx, userId, tree, lang);
    return viewAttempt(result);
  });
}

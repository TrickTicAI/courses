import { and, desc, eq, inArray, notExists } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Transaction } from '../../../platform/db';
import { lessons, sections, user } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import {
  courseForLesson,
  notify,
  finishIfEligible,
  requireLearning,
  visibleLesson,
  readCurriculum,
  httpsUrl,
  hasCourseAccess,
} from '../../courses';
import { teachingRole, requireTeacher, type Reader } from '../../learning';
import { assertReleased } from '../../release-rules';
import { assignments, submissions, attachments } from '../db/schema';

export const taskInput = z.object({
  prompt: z.string().trim().min(1).max(8000),
  required: z.boolean(),
});
export const submissionInput = z
  .object({
    body: z.string().trim().max(16000),
    link: z
      .string()
      .max(2048)
      .refine((value) => httpsUrl.safeParse(value).success)
      .nullable(),
    files: z
      .array(
        z.object({
          name: z
            .string()
            .min(1)
            .max(160)
            .regex(/^[^/\\\p{Cc}]+$/u),
          data: z.base64().min(4).max(699052),
        }),
      )
      .max(4),
  })
  .refine(
    (v) =>
      (!!v.body || !!v.link || !!v.files.length) &&
      v.files.reduce((n, f) => n + f.data.length, 0) <= 699052,
  );
export const assessment = z.object({
  passed: z.boolean(),
  feedback: z.string().trim().min(1).max(8000),
  score: z.int().min(0).max(100).nullable(),
});
export async function saveAssignment(
  tx: Transaction,
  actor: string,
  lessonId: string,
  input: z.infer<typeof taskInput>,
) {
  await requireTeacher(tx, actor, await courseForLesson(tx, lessonId));
  const values = taskInput.parse(input);
  await tx
    .insert(assignments)
    .values({ lessonId, ...values })
    .onConflictDoUpdate({ target: assignments.lessonId, set: values });
}
export async function task(reader: Reader, lessonId: string) {
  const [row] = await reader.select().from(assignments).where(eq(assignments.lessonId, lessonId));
  return row;
}
export async function submit(
  tx: Transaction,
  userId: string,
  lessonId: string,
  input: z.infer<typeof submissionInput>,
) {
  const tree = await requireLearning(tx, userId, await courseForLesson(tx, lessonId));
  visibleLesson(tree, lessonId);
  await assertReleased(tx, tree, lessonId, userId);
  const data = submissionInput.parse(input);
  if (!(await task(tx, lessonId))) throw new ApiProblem(404, 'not_found');
  const [previous] = await tx
    .select()
    .from(submissions)
    .where(and(eq(submissions.userId, userId), eq(submissions.lessonId, lessonId)))
    .orderBy(desc(submissions.attempt))
    .limit(1);
  if (previous?.state === 'passed') throw new ApiProblem(409, 'completion_requirements');
  if (previous?.state === 'pending')
    await tx
      .update(submissions)
      .set({ state: 'superseded' })
      .where(eq(submissions.id, previous.id));
  const [entry] = await tx
    .insert(submissions)
    .values({
      lessonId,
      userId,
      body: data.body,
      link: data.link,
      attempt: (previous?.attempt ?? 0) + 1,
    })
    .returning();
  if (data.files.length)
    await tx
      .insert(attachments)
      .values(
        data.files.map((f) => ({
          submissionId: entry.id,
          name: f.name,
          data: Buffer.from(f.data, 'base64'),
        })),
      );
  return entry.id;
}
export async function reviewSubmission(
  tx: Transaction,
  actor: string,
  id: string,
  input: z.infer<typeof assessment>,
) {
  const [initial] = await tx.select().from(submissions).where(eq(submissions.id, id));
  if (!initial) throw new ApiProblem(404, 'not_found');
  const courseId = await courseForLesson(tx, initial.lessonId);
  await requireTeacher(tx, actor, courseId);
  const [latest] = await tx
    .select()
    .from(submissions)
    .where(and(eq(submissions.lessonId, initial.lessonId), eq(submissions.userId, initial.userId)))
    .orderBy(desc(submissions.attempt))
    .limit(1);
  if (latest.id !== id || latest.state !== 'pending') throw new ApiProblem(409, 'stale_version');
  const data = assessment.parse(input);
  await tx
    .update(submissions)
    .set({
      state: data.passed ? 'passed' : 'failed',
      feedback: data.feedback,
      score: data.score,
      reviewedBy: actor,
    })
    .where(eq(submissions.id, id));
  const tree = await readCurriculum(tx, courseId);
  if (
    data.passed &&
    tree.status === 'published' &&
    (await hasCourseAccess(latest.userId, courseId, tx))
  )
    await finishIfEligible(tx, latest.userId, tree, tree.defaultLocale);
  await notify(tx, {
    userId: latest.userId,
    type: 'reviewed',
    key: 'reviewed:' + id,
    reference: latest.lessonId,
    titles: { [tree.defaultLocale]: data.feedback },
    locale: tree.defaultLocale,
  });
}
export async function outstandingTasks(reader: Reader, userId: string, courseIds: string[]) {
  if (!courseIds.length) return [];
  return reader
    .select({ courseId: sections.courseId, lessonId: assignments.lessonId })
    .from(assignments)
    .innerJoin(lessons, eq(lessons.id, assignments.lessonId))
    .innerJoin(sections, eq(sections.id, lessons.sectionId))
    .where(
      and(
        inArray(sections.courseId, courseIds),
        eq(assignments.required, true),
        notExists(
          reader
            .select({ id: submissions.id })
            .from(submissions)
            .where(
              and(
                eq(submissions.lessonId, assignments.lessonId),
                eq(submissions.userId, userId),
                eq(submissions.state, 'passed'),
              ),
            ),
        ),
      ),
    );
}
export async function submissionsFor(reader: Reader, lessonIds: string[], userId?: string) {
  if (!lessonIds.length) return [];
  const rows = await reader
    .select({ entry: submissions, name: user.name })
    .from(submissions)
    .innerJoin(user, eq(submissions.userId, user.id))
    .where(
      and(
        inArray(submissions.lessonId, lessonIds),
        userId ? eq(submissions.userId, userId) : undefined,
      ),
    )
    .orderBy(desc(submissions.createdAt), desc(submissions.attempt));
  const files = rows.length
    ? await reader
        .select({
          id: attachments.id,
          name: attachments.name,
          submissionId: attachments.submissionId,
        })
        .from(attachments)
        .where(
          inArray(
            attachments.submissionId,
            rows.map((r) => r.entry.id),
          ),
        )
    : [];
  return rows.map((r) => ({
    ...r.entry,
    name: r.name,
    files: files.filter((f) => f.submissionId === r.entry.id),
  }));
}
export async function downloadSubmission(actor: string, id: string) {
  return db().transaction(async (tx) => {
    const [entry] = await tx
      .select({ lessonId: submissions.lessonId, userId: submissions.userId })
      .from(attachments)
      .innerJoin(submissions, eq(submissions.id, attachments.submissionId))
      .where(eq(attachments.id, id));
    if (!entry) throw new ApiProblem(404, 'not_found');
    const courseId = await courseForLesson(tx, entry.lessonId);
    if (!(await teachingRole(tx, actor, courseId))) {
      if (entry.userId !== actor) throw new ApiProblem(403, 'forbidden');
      const tree = await requireLearning(tx, actor, courseId);
      visibleLesson(tree, entry.lessonId);
      await assertReleased(tx, tree, entry.lessonId, actor);
    }
    const [file] = await tx.select().from(attachments).where(eq(attachments.id, id));
    return file;
  });
}

import { buffer } from 'node:stream/consumers';
import { openObject } from '../../storage';
import { z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses, mediaAssets } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { files, quizzes } from '../db/schema';
import { courseInput, id } from './content';
import { reject } from './common';
import { persistTree, readCurriculum } from './curriculum';
import { insertCourseMedia, mediaInput } from './media';
import { quizInput } from './quiz-schema';

const portableQuiz = quizInput.omit({ courseId: true });
const portableMedia = mediaInput.omit({ courseId: true }).extend({ id });
export const courseArchive = z.object({
  format: z.literal('tricktic-course'),
  version: z.literal(1),
  course: courseInput,
  quizzes: z.array(portableQuiz),
  media: z.array(portableMedia),
});
export type CourseArchive = z.infer<typeof courseArchive>;

export function exportCourse(courseId: string): Promise<CourseArchive> {
  return db().transaction(async (tx) => {
    const course = courseInput.parse(await readCurriculum(tx, courseId));
    const assets = await tx
      .select({
        id: files.assetId,
        name: files.name,
        mimeType: mediaAssets.mimeType,
        data: files.data,
      })
      .from(files)
      .innerJoin(mediaAssets, eq(mediaAssets.id, files.assetId))
      .where(eq(files.courseId, courseId))
      .orderBy(files.assetId);
    const assessments = await tx
      .select({ content: quizzes.content })
      .from(quizzes)
      .where(eq(quizzes.courseId, courseId))
      .orderBy(quizzes.id);
    return {
      format: 'tricktic-course',
      version: 1,
      course,
      quizzes: assessments.map(({ content }) => portableQuiz.parse(content)),
      media: await Promise.all(assets.map(async asset => {
        const data = asset.data ?? await buffer(await openObject('attachments/' + asset.id, tx));
        return portableMedia.parse({ ...asset, data: data.toString('base64') });
      })),
    };
  }, { isolationLevel: 'repeatable read' });
}

export async function importCourse(
  tx: Transaction,
  actorId: string,
  archive: CourseArchive,
  slug: string,
) {
  const course = structuredClone(archive.course);
  const title =
    course.translations[course.defaultLocale]?.title ?? reject(400, 'missing_default_translation');
  const [inserted] = await tx
    .insert(courses)
    .values({ title, slug, status: 'draft' })
    .onConflictDoNothing({ target: courses.slug })
    .returning({ id: courses.id });
  if (!inserted) throw new ApiProblem(409, 'slug_taken');
  const courseId = inserted.id;
  const mediaIds = new Map<string, string>();
  for (const item of archive.media) {
    if (mediaIds.has(item.id)) throw new ApiProblem(400, 'duplicate_node');
    const stored = await insertCourseMedia(tx, actorId, { ...item, courseId });
    mediaIds.set(item.id, stored.id);
  }
  const assetId = (old: string) => mediaIds.get(old) ?? reject(400, 'invalid_asset');
  course.coverId = course.coverId && assetId(course.coverId);
  const lessonIds = new Map<string, string>();
  const nodeIds = new Set<string>();
  function freshNode(id: string) {
    if (nodeIds.has(id)) throw new ApiProblem(400, 'duplicate_node');
    nodeIds.add(id);
    return crypto.randomUUID();
  }
  for (const section of course.sections) {
    section.id = freshNode(section.id);
    for (const lesson of section.lessons) {
      const newId = freshNode(lesson.id);
      lessonIds.set(lesson.id, newId);
      lesson.id = newId;
      for (const text of Object.values(lesson.translations)) {
        for (const block of text?.blocks ?? []) {
          if (block.type === 'attachment' || block.type === 'image')
            block.assetId = assetId(block.assetId);
        }
      }
    }
  }
  await persistTree(tx, courseId, course);
  await tx.update(courses).set({ coverId: course.coverId }).where(eq(courses.id, courseId));
  for (const quiz of archive.quizzes) {
    const lessonId =
      quiz.lessonId === null
        ? null
        : (lessonIds.get(quiz.lessonId) ?? reject(400, 'lesson_mismatch'));
    await tx
      .insert(quizzes)
      .values({ courseId, lessonId, version: 1, content: { ...quiz, courseId, lessonId } });
  }
  return { id: courseId };
}

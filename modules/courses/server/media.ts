import { releaseStatuses } from '../../release-rules';
import { z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { files } from '../db/schema';
import { db, type Transaction } from '../../../platform/db';
import { courses, mediaAssets } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { variantKey } from './image-keys';
import { lockCourse, readSnapshot, reject, requireValue } from './common';
import { publicSections, readCurriculum } from './curriculum';
import { hasCourseAccess } from './access-filter';
import { openObject, putBuffer } from '../../storage';
import { buffer } from 'node:stream/consumers';
import { and, isNotNull, like } from 'drizzle-orm';
import { id } from './content';
const types = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'] as const;
export const mediaInput = z.object({
  courseId: id,
  name: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[^/\\\p{Cc}]+$/u),
  mimeType: z.enum(types),
  data: z.base64().min(4).max(5592408),
});
export async function storeMedia(ownerId: string, input: z.infer<typeof mediaInput>) {
  return db().transaction(async (tx) => {
    await lockCourse(tx, input.courseId);
    return insertCourseMedia(tx, ownerId, input);
  });
}

export async function insertCourseMedia(
  tx: Transaction,
  ownerId: string,
  input: z.infer<typeof mediaInput>,
) {
  const data = Buffer.from(input.data, 'base64');
  if (data.length > 4194304) reject(413, 'file_too_large');
  const magic: Record<(typeof types)[number], boolean> = {
    'image/jpeg': data[0] === 255 && data[1] === 216 && data[2] === 255,
    'image/png': data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
    'image/webp':
      data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP',
    'application/pdf': data.toString('ascii', 0, 5) === '%PDF-',
    'text/plain': !data.includes(0),
  };
  if (!magic[input.mimeType]) reject(400, 'invalid_file');
  const id = crypto.randomUUID(),
    url = '/api/courses/media/' + id;
  await putBuffer(tx, 'attachments/' + id, data);
  await tx.insert(mediaAssets).values({ id, url, ownerId, mimeType: input.mimeType });
  await tx.insert(files).values({ courseId: input.courseId, assetId: id, name: input.name });
  return { id, url, name: input.name, mimeType: input.mimeType };
}
export async function accessibleMedia(id: string, viewer?: { id: string; role?: string | null }) {
  return readSnapshot(async (tx) => {
    const [meta] = await tx
      .select({ courseId: files.courseId, name: files.name, mime: mediaAssets.mimeType })
      .from(files)
      .innerJoin(mediaAssets, eq(files.assetId, mediaAssets.id))
      .where(eq(files.assetId, id));
    requireValue(meta);
    if (viewer?.role !== 'admin' && viewer?.role !== 'owner') {
      const tree = await readCurriculum(tx, meta.courseId);
      if (tree.status !== 'published') reject(404, 'not_found');
      if (tree.coverId !== id) {
        const states = await releaseStatuses(tx, tree, viewer?.id);
        const paid = viewer && (await hasCourseAccess(viewer.id, tree.id, tx));
        if (
          !publicSections(tree).some((s) =>
            s.lessons.some(
              (l) =>
                !states.get(l.id)?.locked &&
                (l.preview || paid) &&
                Object.values(l.translations).some((t) =>
                  t?.blocks?.some(
                    (b) => (b.type === 'image' || b.type === 'attachment') && b.assetId === id,
                  ),
                ),
            ),
          )
        )
          reject(404, 'not_found');
      }
    }
    return meta;
  });
}
/**
 * An uploaded picture everyone may see: the cover of a published course, or a picture on a
 * published page. It is served without a viewer check or a ticket and may be cached by anyone.
 * Lesson media and unpublished covers return undefined and keep the session-bound ticket.
 */
export async function publicImage(id: string) {
  const [meta] = await db()
    .select({ name: files.name, mime: mediaAssets.mimeType, cover: courses.id })
    .from(files)
    .innerJoin(mediaAssets, eq(files.assetId, mediaAssets.id))
    .leftJoin(courses, and(eq(courses.coverId, id), eq(courses.status, 'published')))
    .where(and(eq(files.assetId, id), like(mediaAssets.mimeType, 'image/%')))
    .limit(1);
  if (!meta) return undefined;
  if (meta.cover) return meta;
  const { pageShowsImage } = await import('../../pages');
  return (await pageShowsImage('/api/courses/media/' + id)) ? meta : undefined;
}
/**
 * The picture resized to `width` pixels (never enlarged) as WebP. The first request makes the
 * copy and stores it next to the original; later ones read the stored copy.
 */
export async function imageVariant(id: string, width: number) {
  const key = variantKey(id, width);
  try {
    return await buffer(await openObject(key));
  } catch (error) {
    if (!(error instanceof ApiProblem && error.status === 404)) throw error;
  }
  const { default: sharp } = await import('sharp');
  const data = await sharp(await readMedia(id), { limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 74, effort: 4 })
    .toBuffer();
  try {
    await db().transaction((tx) => putBuffer(tx, key, data));
  } catch (error) {
    // Two first requests at once: the other one stored the same copy.
    if ((error as { cause?: { code?: string } }).cause?.code !== '23505') throw error;
  }
  return data;
}
export async function readMedia(id: string) {
  const [row] = await db().select({ data: files.data }).from(files).where(eq(files.assetId, id));
  return requireValue(row).data ?? (await buffer(await openObject('attachments/' + id)));
}
export async function moveLegacyFiles() {
  for (;;) {
    const changed = await db().transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(files)
        .where(isNotNull(files.data))
        .limit(1)
        .for('update');
      if (!row?.data) return false;
      await putBuffer(tx, 'attachments/' + row.assetId, row.data);
      await tx.update(files).set({ data: null }).where(eq(files.assetId, row.assetId));
      return true;
    });
    if (!changed) return;
  }
}

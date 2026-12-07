import { and, eq, inArray } from 'drizzle-orm';
import type { Transaction } from '../../../platform/db';
import { enqueue } from '../../../platform/jobs';
import { ApiProblem } from '../../../platform/http/router';
import { videos } from '../db/schema';
export async function verifyReferences(tx: Transaction, lessonId: string, ids: string[]) {
  if (!ids.length) return;
  const rows = await tx
    .select({ id: videos.id })
    .from(videos)
    .where(and(eq(videos.lessonId, lessonId), inArray(videos.id, ids)));
  if (new Set(ids).size !== rows.length) throw new ApiProblem(400, 'invalid_video');
}
export async function releaseVideos(tx: Transaction, ids: string[], removedLessons: string[]) {
  const removed = removedLessons.length
    ? await tx
        .delete(videos)
        .where(inArray(videos.lessonId, removedLessons))
        .returning({ id: videos.id })
    : [];
  if (ids.length)
    removed.push(
      ...(await tx.delete(videos).where(inArray(videos.id, ids)).returning({ id: videos.id })),
    );
  for (const row of removed) await enqueue(tx, 'video.cleanup', row);
}

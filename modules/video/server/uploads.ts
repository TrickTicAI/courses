import { eq } from 'drizzle-orm';
import { mkdir, open, rm } from 'node:fs/promises';
import path from 'node:path';
import { db, type Transaction } from '../../../platform/db';
import { enqueue } from '../../../platform/jobs';
import { ApiProblem } from '../../../platform/http/router';
import { mediaRoot } from '../../storage';
import { videos } from '../db/schema';

export const uploadPath = (id: string) => path.join(mediaRoot(), 'uploads', id);
export async function asset(id: string, tx?: Transaction) {
  const query = (tx ?? db()).select().from(videos).where(eq(videos.id, id));
  const [row] = await (tx ? query.for('update') : query);
  if (!row) throw new ApiProblem(404, 'not_found');
  return row;
}
export async function appendChunk(id: string, offset: number, body: ReadableStream<Uint8Array>) {
  return db().transaction(async (tx) => {
    const row = await asset(id, tx);
    if (row.offset !== offset || row.status !== 'uploading')
      throw new ApiProblem(409, 'offset_changed');
    await mkdir(path.dirname(uploadPath(id)), { recursive: true });
    const file = await open(uploadPath(id), offset ? 'r+' : 'w', 0o600);
    let end = offset;
    try {
      if ((await file.stat()).size < offset) throw new ApiProblem(409, 'upload_missing');
      await file.truncate(offset); // roll back any bytes left by an interrupted request
      for await (const chunk of body) {
        if (end + chunk.length > Math.min(row.size, offset + 1024 * 1024))
          throw new ApiProblem(400, 'chunk_too_large');
        let written = 0;
        while (written < chunk.length) {
          const part = await file.write(chunk, written, chunk.length - written, end);
          written += part.bytesWritten;
          end += part.bytesWritten;
        }
      }
      if (end === offset) throw new ApiProblem(400, 'empty_chunk');
      await file.sync();
    } finally {
      await file.close();
    }
    const done = end === row.size;
    await tx
      .update(videos)
      .set({ offset: end, status: done ? 'queued' : 'uploading' })
      .where(eq(videos.id, id));
    if (done) await enqueue(tx, 'video.convert', { id });
    return { offset: end };
  });
}
export async function clearUpload(id: string) {
  await rm(uploadPath(id), { force: true });
}

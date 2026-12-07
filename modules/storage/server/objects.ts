import { eq, like, isNotNull, ne, or, sql } from 'drizzle-orm';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { db, type Transaction } from '../../../platform/db';
import { getSetting, setSetting } from '../../../platform/settings';
import { ApiProblem } from '../../../platform/http/router';
import { objects, type Backend } from '../db/schema';
import { digestOf, readBytes, writeBytes, removeBytes, mediaRoot } from './backend';

export async function tempDirectory() {
  const dir = path.join(mediaRoot(), 'tmp');
  await mkdir(dir, { recursive: true });
  return mkdtemp(path.join(dir, 'work-'));
}
export async function putFile(tx: Transaction, key: string, file: string) {
  await tx.execute(sql`select pg_advisory_xact_lock_shared(140016)`);
  const backend = await getSetting('storage.backend', tx);
  const size = (await stat(file)).size;
  const digest = await digestOf(createReadStream(file));
  await writeBytes(key, backend, file, digest);
  await tx.insert(objects).values({ key, backend, size, digest });
}
export async function putBuffer(tx: Transaction, key: string, data: Uint8Array) {
  const dir = await tempDirectory();
  try {
    const file = path.join(dir, 'source');
    await writeFile(file, data, { mode: 0o600 });
    await putFile(tx, key, file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export async function openObject(
  key: string,
  reader?: Transaction,
): Promise<import('node:stream').Readable> {
  if (!reader) return db().transaction((tx) => openObject(key, tx));
  const [row] = await reader.select().from(objects).where(eq(objects.key, key)).for('share');
  if (!row) throw new ApiProblem(404, 'not_found');
  return readBytes(key, row.backend);
}
export async function storageUsed() {
  const [row] = await db()
    .select({ bytes: sql<number>`coalesce(sum(${objects.size}),0)`.mapWith(Number) })
    .from(objects);
  return row.bytes;
}
// A durable pointer records the verified destination before source cleanup. A retry
// after either commit resumes at the remaining step for this exact object.
export async function moveObjects(target: Backend) {
  await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(140016)`);
    await setSetting('storage.backend', target, tx);
  });
  let moved = 0;
  for (;;) {
    const changed = await db().transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(objects)
        .where(or(ne(objects.backend, target), isNotNull(objects.previous)))
        .limit(1)
        .for('update');
      if (!row) return false;
      if (row.previous) {
        await removeBytes(row.key, row.previous);
        await tx.update(objects).set({ previous: null }).where(eq(objects.key, row.key));
      } else {
        const dir = await tempDirectory();
        try {
          const file = path.join(dir, 'move');
          await pipeline(await readBytes(row.key, row.backend), createWriteStream(file));
          if ((await digestOf(createReadStream(file))) !== row.digest)
            throw Error('Source checksum mismatch');
          await writeBytes(row.key, target, file, row.digest);
          if ((await digestOf(await readBytes(row.key, target))) !== row.digest)
            throw Error('Destination checksum mismatch');
          await tx
            .update(objects)
            .set({ backend: target, previous: row.backend })
            .where(eq(objects.key, row.key));
          moved++;
        } finally {
          await rm(dir, { recursive: true, force: true });
        }
      }
      return true;
    });
    if (!changed) return moved;
  }
}

export async function removeVideoFiles(id: string) {
  await db().transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(objects)
      .where(like(objects.key, 'video/' + id + '/%'))
      .for('update');
    for (const row of rows) {
      await removeBytes(row.key, row.backend);
      if (row.previous) await removeBytes(row.key, row.previous);
      await tx.delete(objects).where(eq(objects.key, row.key));
    }
  });
}

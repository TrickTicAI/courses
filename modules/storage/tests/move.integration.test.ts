import { expect, it, vi } from 'vitest';
import { text } from 'node:stream/consumers';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { db } from '../../../platform/db';
import { setSetting } from '../../../platform/settings';
import { putBuffer, openObject, moveObjects } from '../server/objects';
import { objects } from '../db/schema';

it('verifies each object before switching, resumes a failed copy and moves files back', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'courses-move-'));
  vi.stubEnv('COURSES_MEDIA_DIR', root);
  const endpoint = process.env.COURSES_TEST_S3_ENDPOINT;
  const key = 'attachments/' + crypto.randomUUID();
  const config = {
    endpoint: endpoint ?? 'https://s3.example.test',
    bucket: 'courses-fixture',
    region: 'us-east-1',
    accessKeyId: 'courses-fixture',
    secretAccessKey: 'courses-fixture-secret',
  };
  let stored: Uint8Array | undefined;
  let corrupt = true;
  const fake = endpoint
    ? undefined
    : vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        if (init?.method === 'PUT') {
          stored = new Uint8Array(await new Response(init.body).arrayBuffer());
          return new Response();
        }
        if (init?.method === 'DELETE') {
          stored = undefined;
          return new Response();
        }
        return new Response(corrupt ? 'damaged copy' : Buffer.from(stored!));
      });
  try {
    await setSetting('storage.s3', config);
    await db().transaction((tx) => putBuffer(tx, key, Buffer.from('lesson notes')));
    if (!endpoint) {
      await expect(moveObjects('s3')).rejects.toThrow('checksum mismatch');
      expect(await text(await openObject(key))).toBe('lesson notes');
      corrupt = false;
    }
    expect(await moveObjects('s3')).toBe(1);
    expect(await text(await openObject(key))).toBe('lesson notes');
    expect(await moveObjects('s3')).toBe(0);
    expect(await moveObjects('local')).toBe(1);
    expect(await text(await openObject(key))).toBe('lesson notes');
    expect(await db().select().from(objects)).toMatchObject([
      { backend: 'local', previous: null, size: 12 },
    ]);
  } finally {
    fake?.mockRestore();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});

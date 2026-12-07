import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { router, ApiProblem } from '../../../platform/http/router';
import { db } from '../../../platform/db';
import {
  discardObject,
  backend,
  putBuffer,
  s3Settings,
  storageUsed,
  verifyBucket,
  configureStorage,
} from '../../storage';
import { administrative } from '../../accounts';
import { getSetting, setSetting } from '../../../platform/settings';
import { credentials, providerName, providerNames } from '../settings';
import { courseVideoSettings, videos } from '../db/schema';
import { asset, appendChunk } from './uploads';
import { input, language, maximumBytes } from './model';
import { connection, identifier, importIdentifier, verifyProvider } from './providers';

export const adminRoutes = router()
  .get('/connections', async (c) =>
    c.json(
      await administrative(c.req.raw.headers, true, async (tx) => ({
        backend: await getSetting('storage.backend', tx),
        s3: !!(await getSetting('storage.s3', tx)),
        bytes: await storageUsed(),
        providers: Object.fromEntries(
          await Promise.all(
            providerNames.map(async (p) => [p, !!(await getSetting(`video.${p}`, tx))]),
          ),
        ),
      })),
    ),
  )
  .post('/connections/:name', async (c) => {
    const name = input(z.enum([...providerNames, 's3', 'local']), c.req.param('name'));
    const payload: unknown = await c.req.json();
    await administrative(c.req.raw.headers, true, async (tx) => {
      const save = c.req.query('save') === 'true';
      if (name === 'local') {
        if (save) await configureStorage(tx, backend.parse(name));
      } else if (name === 's3') {
        const config =
          payload === null ? await getSetting('storage.s3', tx) : input(s3Settings, payload);
        if (!config) throw new ApiProblem(409, 'storage_unconfigured');
        await verifyBucket(config);
        if (save) await configureStorage(tx, name, config);
      } else {
        const config = payload === null ? await connection(name) : input(credentials, payload);
        if (config.provider !== name) throw new ApiProblem(400, 'invalid_input');
        await verifyProvider(config);
        if (save) await setSetting(`video.${name}`, config, tx);
      }
    });
    return c.json({ ok: true });
  })
  .get('/course/:id', async (c) => {
    const [row] = await db()
      .select()
      .from(courseVideoSettings)
      .where(eq(courseVideoSettings.courseId, input(z.uuid(), c.req.param('id'))));
    return c.json({ watermark: row?.watermark ?? false });
  })
  .put('/course/:id', async (c) => {
    const courseId = input(z.uuid(), c.req.param('id'));
    const value = input(z.object({ watermark: z.boolean() }), await c.req.json());
    await db()
      .insert(courseVideoSettings)
      .values({ courseId, ...value })
      .onConflictDoUpdate({ target: courseVideoSettings.courseId, set: value });
    return c.json(value);
  })
  .post('/uploads', async (c) => {
    const value = input(
      z.object({
        lessonId: z.uuid(),
        size: z.int().min(1).max(maximumBytes),
        name: z.string().min(1).max(200),
      }),
      await c.req.json(),
    );
    const [row] = await db()
      .insert(videos)
      .values({ ...value, provider: 'local', status: 'uploading' })
      .returning({ id: videos.id });
    return c.json(row, 201);
  })
  .post('/imports', async (c) => {
    const { provider, id, lessonId } = input(
      z.object({ provider: providerName, id: identifier, lessonId: z.uuid() }),
      await c.req.json(),
    );
    const remote = await importIdentifier(await connection(provider), id);
    const [row] = await db()
      .insert(videos)
      .values({ lessonId, provider, remote, name: id, status: 'ready', progress: 100 })
      .returning({ id: videos.id });
    return c.json(row, 201);
  })
  .get('/:id', async (c) => c.json(await asset(input(z.uuid(), c.req.param('id')))))
  .patch('/:id', async (c) => {
    const id = input(z.uuid(), c.req.param('id'));
    const offset = input(z.coerce.number().int().min(0), c.req.header('upload-offset'));
    if (!c.req.raw.body) throw new ApiProblem(400, 'empty_chunk');
    return c.json(await appendChunk(id, offset, c.req.raw.body));
  })
  .put('/:id/captions/:lang', async (c) => {
    const id = input(z.uuid(), c.req.param('id'));
    const lang = input(language, c.req.param('lang'));
    const text = await c.req.text();
    if (
      !/^WEBVTT(?:[ \t][^\r\n]*)?\r?\n/.test(text) ||
      text.includes('\0') ||
      text.length > 512 * 1024
    )
      throw new ApiProblem(400, 'invalid_captions');
    await db().transaction(async (tx) => {
      const row = await asset(id, tx);
      const key = 'video/' + id + '/' + crypto.randomUUID() + '.vtt';
      await putBuffer(tx, key, Buffer.from(text));
      if (row.captions[lang]) await discardObject(tx, row.captions[lang]);
      await tx
        .update(videos)
        .set({ captions: { ...row.captions, [lang]: key } })
        .where(eq(videos.id, id));
    });
    return c.json({ ok: true });
  });

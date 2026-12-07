import { Readable } from 'node:stream';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { router, ApiProblem } from '../../../platform/http/router';
import { db } from '../../../platform/db';
import { authorizeLessonVideo } from '../../courses';
import { checkTicket, issueTicket, lifetime, mediaViewer, openObject } from '../../storage';
import { courseVideoSettings, resumePositions } from '../db/schema';
import { input } from './model';
import { asset } from './uploads';
import { connection, hostedAddress } from './providers';
async function allowed(id: string, headers: Headers) {
  const row = await asset(input(z.uuid(), id));
  const viewer = await mediaViewer(headers);
  const { courseId, preview } = await authorizeLessonVideo(
    row.lessonId,
    '/api/video/' + id,
    viewer,
  );
  if (row.status !== 'ready') throw new ApiProblem(409, 'video_pending');
  const binding = preview ? 'preview' : viewer!.binding;
  return { row, viewer, binding, courseId, preview };
}
const types = {
  m3u8: 'application/vnd.apple.mpegurl',
  ts: 'video/mp2t',
  jpg: 'image/jpeg',
  vtt: 'text/vtt; charset=utf-8',
};
export const routes = router()
  .post('/:id/position', async (c) => {
    const { row, viewer } = await allowed(c.req.param('id'), c.req.raw.headers);
    if (!viewer) throw new ApiProblem(401, 'unauthenticated');
    const { seconds } = input(
      z.object({
        seconds: z
          .int()
          .min(0)
          .max(7 * 86400),
      }),
      await c.req.json(),
    );
    await db()
      .insert(resumePositions)
      .values({ userId: viewer.id, videoId: row.id, seconds })
      .onConflictDoUpdate({
        target: [resumePositions.videoId, resumePositions.userId],
        set: { seconds },
      });
    return c.json({ ok: true });
  })
  .get('/:id/poster', async (c) => {
    const { row, binding } = await allowed(c.req.param('id'), c.req.raw.headers);
    if (row.provider !== 'local')
      return c.redirect(
        await hostedAddress(
          await connection(row.provider),
          row.remote!,
          Math.floor(Date.now() / 1000) + lifetime,
          true,
        ),
        307,
      );
    return c.redirect(
      '/api/video/' + row.id + '/files/' + issueTicket(row.id, binding) + '/poster.jpg',
      307,
    );
  })
  .get('/:id', async (c) => {
    const { row, binding, courseId, viewer, preview } = await allowed(
      c.req.param('id'),
      c.req.raw.headers,
    );
    const [prefs] = await db()
      .select()
      .from(courseVideoSettings)
      .where(eq(courseVideoSettings.courseId, courseId));
    const base = '/api/video/' + row.id + '/files/' + issueTicket(row.id, binding) + '/';
    const [position] = viewer
      ? await db()
          .select()
          .from(resumePositions)
          .where(and(eq(resumePositions.videoId, row.id), eq(resumePositions.userId, viewer.id)))
      : [];
    const exp = Math.floor(Date.now() / 1000) + lifetime;
    const url =
      row.provider === 'local'
        ? base + 'master.m3u8'
        : await hostedAddress(await connection(row.provider), row.remote!, exp);
    return c.json({
      url,
      expires: exp,
      position: position?.seconds ?? null,
      remember: !!viewer,
      captions: Object.keys(row.captions).map((lang) => ({
        lang,
        url: base + 'caption-' + lang + '.vtt',
      })),
      watermark: !preview && prefs?.watermark ? viewer?.email : null,
    });
  })
  .get('/:id/files/:ticket/:name', async (c) => {
    const { row, binding } = await allowed(c.req.param('id'), c.req.raw.headers);
    checkTicket(c.req.param('ticket'), row.id, binding);
    const name = c.req.param('name');
    const match = /^caption-([a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2})\.vtt$/.exec(name);
    const key = match
      ? row.captions[match[1]]
      : row.provider === 'local' &&
          /^(?:master\.m3u8|v[01]\.m3u8|v[01]-\d{5}\.ts|poster\.jpg)$/.test(name)
        ? 'video/' + row.id + '/' + name
        : undefined;
    if (!key) throw new ApiProblem(404, 'not_found');
    const stream = await openObject(key);
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
      headers: {
        'content-type': types[name.split('.').pop() as keyof typeof types],
        'cache-control': 'private, no-store',
      },
    });
  });

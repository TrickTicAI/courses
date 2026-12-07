import { HTTPException } from 'hono/http-exception';
import { createRoute, z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses } from '../../../platform/db/schema';
import { courseRouter, body, success, binary } from './http';
import * as v from './views';
import { id, idParams, localeQuery, flag } from './content';
import { currentUser, signed } from './session';
import { language, requireValue } from './common';
import { listCourses, readPublished, summarize } from './curriculum';
import { getLesson, recordProgress, progressOutline } from './learning';
import { myCourses } from './library';
import { mediaViewer, issueTicket, checkTicket } from '../../storage';
import { accessibleMedia, imageVariant, publicImage, readMedia } from './media';
import { imageWidthFor } from '../../../platform/ui/src/lib/images';
import { learnerQuizzes, submitQuiz, attemptView } from './quizzes';
import { answers } from './quiz-schema';
import { myCertificates, verifyCertificate, downloadCertificate } from './certificates';
import { calendar, calendarFile } from './events';
import { latestNotices, listNotices, markNotice, unreadNotices } from './notices';
export const routes = courseRouter()
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/progress',
      tags: ['Courses'],
      summary: 'Progress for every published lesson in syllabus order.',
      request: { params: idParams },
      responses: success(
        z.array(
          z.object({
            lessonId: id,
            completed: z.boolean(),
            watched: v.watch,
            lastAt: z.iso.datetime().nullable(),
          }),
        ),
      ),
    }),
    async (c) =>
      c.json(
        await progressOutline((await signed(c.req.raw.headers)).id, c.req.valid('param').id),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/catalogue',
      summary:
        'Locale-specific published catalogue in editorial order. Search matches titles and descriptions.',
      tags: ['Courses'],
      request: { query: localeQuery.extend({ q: z.string().max(200).optional() }) },
      responses: success(z.array(v.catalogItem)),
    }),
    async (c) => {
      const q = c.req.valid('query');
      c.header('Cache-Control', 'public, max-age=30');
      return c.json(await listCourses(await language(q.locale), false, q.q), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/catalogue/{slug}',
      summary:
        'Published course with its ordered syllabus. Includes lesson titles and preview flags.',
      tags: ['Courses'],
      request: { params: z.object({ slug: z.string().min(1).max(120) }), query: localeQuery },
      responses: success(v.syllabus),
    }),
    async (c) => {
      const [row] = await db()
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.slug, c.req.valid('param').slug));
      const tree = await readPublished(requireValue(row).id);
      c.header('Cache-Control', 'public, max-age=30');
      return c.json(summarize(tree, await language(c.req.valid('query').locale)), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/lessons/{id}',
      summary:
        'Published lesson, adjacent lesson IDs and the current learner’s progress. An admin previews drafts through the curriculum endpoint.',
      tags: ['Courses'],
      request: { params: idParams, query: localeQuery },
      responses: success(v.lessonView),
    }),
    async (c) => {
      const viewer = await currentUser(c.req.raw.headers);
      return c.json(
        await getLesson(
          c.req.valid('param').id,
          viewer?.id,
          await language(c.req.valid('query').locale),
          viewer?.role,
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/media/{id}',
      summary:
        'Download the referenced file. Visibility follows published content that uses this asset; filenames and Content-Disposition are set by the server. A published course cover or a picture on a published page is public and cacheable; other files redirect once to a short-lived, session-bound address. For pictures, w asks for a resized WebP copy at the smallest stored width of at least w pixels.',
      tags: ['Courses'],
      request: {
        params: idParams,
        query: z.object({ w: z.coerce.number().int().min(1).max(8192).optional(), ticket: z.string().optional() }),
      },
      responses: {
        ...binary('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'),
        304: { description: 'Not modified' },
      },
    }),
    async (c) => {
      const id = c.req.valid('param').id;
      const { w, ticket } = c.req.valid('query');
      const shown = await publicImage(id);
      if (shown) return sendMedia(c.req.raw, id, shown, w, 'public, max-age=3600, stale-while-revalidate=86400');
      const viewer = await mediaViewer(c.req.raw.headers);
      const f = await accessibleMedia(id, viewer);
      const resource = 'attachments/' + id;
      const binding = viewer?.binding ?? 'preview';
      if (ticket === undefined)
        return c.redirect(c.req.path + '?' + (w ? 'w=' + w + '&' : '') + 'ticket=' + issueTicket(resource, binding), 307);
      checkTicket(ticket, resource, binding);
      return sendMedia(c.req.raw, id, f, w, 'private, no-store');
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/mine',
      summary: 'Active published enrolments with resume position and course progress.',
      tags: ['Courses'],
      request: { query: localeQuery },
      responses: success(z.array(v.libraryItem)),
    }),
    async (c) => {
      return c.json(
        await myCourses(
          (await signed(c.req.raw.headers)).id,
          await language(c.req.valid('query').locale),
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/mine/{id}',
      tags: ['Courses'],
      summary:
        'Private library entry for one course. Returns null without an active published enrolment.',
      request: { params: idParams, query: localeQuery },
      responses: success(v.libraryItem.nullable()),
    }),
    async (c) => {
      const viewer = await signed(c.req.raw.headers);
      const [entry] = await myCourses(
        viewer.id,
        await language(c.req.valid('query').locale),
        c.req.valid('param').id,
      );
      return c.json(entry ?? null, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/lessons/{id}/progress',
      summary: 'Record a visit, watch percentage, or completion request.',
      tags: ['Courses'],
      request: {
        params: idParams,
        query: localeQuery,
        body: body(
          z.object({
            complete: z.boolean().optional(),
            video: z.object({ id, percent: z.int().min(0).max(100) }).optional(),
          }),
        ),
      },
      responses: success(z.object({ completed: z.boolean(), watched: v.watch, course: v.summary })),
    }),
    async (c) => {
      return c.json(
        await recordProgress(
          (await signed(c.req.raw.headers)).id,
          c.req.valid('param').id,
          c.req.valid('json'),
          await language(c.req.valid('query').locale),
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/quizzes',
      summary:
        'All course quizzes and published lesson quizzes, current user’s attempts and localized questions. Answer keys stay private.',
      tags: ['Courses'],
      request: { params: idParams, query: localeQuery },
      responses: success(z.array(v.quizView)),
    }),
    async (c) => {
      return c.json(
        await learnerQuizzes(
          c.req.valid('param').id,
          (await signed(c.req.raw.headers)).id,
          await language(c.req.valid('query').locale),
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/quizzes/{id}/attempts',
      summary: 'Grade one submission. Reusing its requestId returns the original result.',
      tags: ['Courses'],
      request: {
        params: idParams,
        query: localeQuery,
        body: body(z.object({ requestId: id, version: z.int().positive(), answers })),
      },
      responses: success(attemptView),
    }),
    async (c) => {
      return c.json(
        await submitQuiz(
          (await signed(c.req.raw.headers)).id,
          c.req.valid('param').id,
          c.req.valid('json'),
          await language(c.req.valid('query').locale),
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/certificates',
      summary: 'Certificates belonging to this learner.',
      tags: ['Courses'],
      request: {},
      responses: success(z.array(v.certView)),
    }),
    async (c) => {
      return c.json(await myCertificates((await signed(c.req.raw.headers)).id), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/certificates/{id}/verify',
      summary:
        'Verify one certificate by its unguessable ID. The record contains the display name and issuance snapshot.',
      tags: ['Courses'],
      request: { params: idParams },
      responses: success(v.certView),
    }),
    async (c) => {
      return c.json(await verifyCertificate(c.req.valid('param').id), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/certificates/{id}/pdf',
      summary: 'Download the branded PDF in its issuance language.',
      tags: ['Courses'],
      request: { params: idParams },
      responses: binary('application/pdf'),
    }),
    async (c) => {
      const id = c.req.valid('param').id;
      const viewer = await mediaViewer(c.req.raw.headers);
      if (!viewer) throw new HTTPException(401);
      const resource = 'certificates/' + id;
      const token = c.req.query('ticket');
      if (token === undefined) {
        await downloadCertificate(viewer.id,id);
        return c.redirect(c.req.path + '?ticket=' + issueTicket(resource, viewer.binding),307);
      }
      checkTicket(token,resource,viewer.binding);
      const bytes = await downloadCertificate(viewer.id, id);
      return new Response(new Uint8Array(bytes), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="certificate-' + id + '.pdf"',
          'Cache-Control': 'private, no-store',
        },
      });
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/events',
      summary:
        'Public occurrences plus events for the learner’s active published courses. Time range is half-open and at most 366 days.',
      tags: ['Courses'],
      request: {
        query: localeQuery.extend({
          from: z.iso.datetime({ offset: true }),
          to: z.iso.datetime({ offset: true }),
        }),
      },
      responses: success(z.array(v.eventView)),
    }),
    async (c) => {
      const q = c.req.valid('query');
      return c.json(
        await calendar(
          (await currentUser(c.req.raw.headers))?.id,
          new Date(q.from),
          new Date(q.to),
          await language(q.locale),
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/events/{id}/calendar',
      summary: 'Download the event series as an RFC 5545 calendar file.',
      tags: ['Courses'],
      request: { params: idParams, query: localeQuery },
      responses: binary('text/calendar'),
    }),
    async (c) => {
      const value = await calendarFile(
        c.req.valid('param').id,
        (await currentUser(c.req.raw.headers))?.id,
        await language(c.req.valid('query').locale),
      );
      return new Response(value, {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="event.ics"',
          'Cache-Control': 'private, no-store',
        },
      });
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/notifications',
      summary: 'Page of own visible notifications (newest first) plus total unread count.',
      tags: ['Courses'],
      request: {
        query: localeQuery.extend({
          limit: z.coerce.number().int().min(1).max(100).default(50),
          offset: z.coerce.number().int().min(0).max(100000).default(0),
        }),
      },
      responses: success(z.object({ unread: z.int(), items: z.array(v.noticeView) })),
    }),
    async (c) => {
      const q = c.req.valid('query');
      return c.json(
        await listNotices(
          (await signed(c.req.raw.headers)).id,
          await language(q.locale),
          q.limit,
          q.offset,
        ),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/notifications/latest',
      summary: 'The newest five own notifications as sentences with their links, plus the unread count (the header bell pop-up).',
      tags: ['Courses'],
      request: { query: localeQuery },
      responses: success(
        z.object({
          unread: z.int(),
          items: z.array(
            z.object({
              id,
              kind: z.string(),
              text: z.string(),
              href: z.string().nullable(),
              read: z.boolean(),
              markRead: z.string(),
              createdAt: z.iso.datetime(),
            }),
          ),
        }),
      ),
    }),
    async (c) => {
      c.header('Cache-Control', 'private, no-store');
      return c.json(
        await latestNotices((await signed(c.req.raw.headers)).id, await language(c.req.valid('query').locale)),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/notifications/unread',
      summary: 'How many own notifications are unread and not dismissed (the header bell).',
      tags: ['Courses'],
      responses: success(z.object({ count: z.int() })),
    }),
    async (c) => {
      c.header('Cache-Control', 'private, no-store');
      return c.json({ count: await unreadNotices((await signed(c.req.raw.headers)).id) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'patch',
      path: '/notifications/{id}',
      summary: 'Mark an own notice read or dismiss it.',
      tags: ['Courses'],
      request: { params: idParams, body: body(z.object({ action: z.enum(['read', 'dismiss']) })) },
      responses: success(flag),
    }),
    async (c) => {
      await markNotice(
        (await signed(c.req.raw.headers)).id,
        c.req.valid('param').id,
        c.req.valid('json').action === 'dismiss',
      );
      return c.json({ ok: true as const }, 200);
    },
  );

/** The file, or a resized copy of a picture, with headers that keep it from running as a page. */
async function sendMedia(
  request: Request,
  id: string,
  f: { name: string; mime: string },
  wanted: number | undefined,
  cache: string,
) {
  const width = wanted && f.mime.startsWith('image/') ? imageWidthFor(wanted) : undefined;
  // An asset's bytes never change (a new upload is a new asset), so its id names its version.
  const etag = `"${id}${width ? '-w' + width : ''}"`;
  const headers: Record<string, string> = {
    'Content-Type': width ? 'image/webp' : f.mime,
    'Content-Disposition':
      (f.mime.startsWith('image/') ? 'inline' : 'attachment') +
      "; filename*=UTF-8''" +
      encodeURIComponent(width ? f.name.replace(/\.[^.]*$/, '') + '.webp' : f.name),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': cache,
  };
  if (cache.startsWith('public')) {
    headers.ETag = etag;
    if (request.headers.get('if-none-match')?.split(/,\s*/).includes(etag))
      return new Response(null, { status: 304, headers });
  }
  const data = width ? await imageVariant(id, width) : await readMedia(id);
  return new Response(new Uint8Array(data), { headers });
}

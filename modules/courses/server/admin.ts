import { createRoute, z } from '@hono/zod-openapi';
import { db, type Transaction } from '../../../platform/db';
import { grantNewCatalogCourse, lockSellingCatalog } from '../../billing';
import { courseRouter, body, success } from './http';
import * as v from './views';
import { id, idParams, localeQuery, flag, courseInput, curriculum, textCopy } from './content';
import { signed } from './session';
import { language } from './common';
import {
  listCourses,
  readCurriculum,
  saveCourse,
  removeCourse,
  reorderCourses,
} from './curriculum';
import { storeMedia, mediaInput } from './media';
import { adminQuizzes, saveQuiz, deleteQuiz } from './quizzes';
import { quizInput } from './quiz-schema';
import { adminEvents, saveEvent, deleteEvent, eventInput } from './events';
import { announce } from './notices';
import { findPeople } from './people';
import { refreshPublicPages } from './cache';
const publication = { lock: (tx: Transaction) => lockSellingCatalog(tx, true), grant: grantNewCatalogCourse };
const editor = courseRouter();
// Every successful change here can alter a cached public page; drop those copies.
editor.use('*', async (c, next) => {
  await next();
  if (c.req.method !== 'GET' && c.res.status < 300) refreshPublicPages();
});
export const adminRoutes = editor
  .openapi(
    createRoute({
      method: 'get',
      path: '/people',
      summary:
        'Up to ten accounts whose name or email contains the query, for choosing one announcement recipient.',
      tags: ['Courses'],
      request: { query: z.object({ q: z.string().trim().min(1).max(200) }) },
      responses: success(
        z.array(z.object({ id: z.string(), name: z.string(), email: z.string() })),
      ),
    }),
    async (c) => c.json(await findPeople(c.req.valid('query').q), 200),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      summary: 'List all courses, including drafts and archived courses.',
      tags: ['Courses'],
      request: { query: localeQuery.extend({ q: z.string().max(200).optional() }) },
      responses: success(z.array(v.catalogItem)),
    }),
    async (c) => {
      const q = c.req.valid('query');
      return c.json(await listCourses(await language(q.locale), true, q.q), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      summary:
        'Create a course with an ordered tree. Use client-generated UUIDs for sections and lessons.',
      tags: ['Courses'],
      request: { body: body(courseInput) },
      responses: success(v.saved),
    }),
    async (c) => {
      return c.json(await saveCourse(c.req.valid('json'), publication), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      summary:
        'Get the entire editable curriculum, including every locale and the current revision.',
      tags: ['Courses'],
      request: { params: idParams },
      responses: success(curriculum),
    }),
    async (c) => {
      return c.json(await readCurriculum(db(), c.req.valid('param').id), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      summary:
        'Atomically replace the curriculum using the last read revision; preserves unchanged node IDs.',
      tags: ['Courses'],
      request: {
        params: idParams,
        body: body(courseInput.extend({ revision: z.int().positive() })),
      },
      responses: success(v.saved),
    }),
    async (c) => {
      const input = c.req.valid('json');
      return c.json(
        await saveCourse(input, publication, { id: c.req.valid('param').id, revision: input.revision }),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      summary: 'Delete the course and its children. Existing billing orders protect their course.',
      tags: ['Courses'],
      request: {
        params: idParams,
        query: z.object({ revision: z.coerce.number().int().positive() }),
      },
      responses: success(flag),
    }),
    async (c) => {
      await removeCourse(c.req.valid('param').id, c.req.valid('query').revision);
      return c.json({ ok: true as const }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/catalogue/order',
      summary: 'Set the full catalogue order. IDs must be a permutation of all courses.',
      tags: ['Courses'],
      request: { body: body(z.object({ ids: z.array(id).max(10000) })) },
      responses: success(flag),
    }),
    async (c) => {
      await reorderCourses(c.req.valid('json').ids);
      return c.json({ ok: true as const }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/media',
      summary: 'Upload a file to a course before referencing its ID in the curriculum.',
      tags: ['Courses'],
      request: { body: body(mediaInput) },
      responses: success(z.object({ id, url: z.string(), name: z.string(), mimeType: z.string() })),
    }),
    async (c) => {
      return c.json(
        await storeMedia((await signed(c.req.raw.headers)).id, c.req.valid('json')),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/quizzes',
      summary: 'Read all editable quizzes and answer keys for the course.',
      tags: ['Courses'],
      request: { params: idParams },
      responses: success(z.array(quizInput.extend({ id, version: z.int() }))),
    }),
    async (c) => {
      return c.json(await adminQuizzes(c.req.valid('param').id), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/quizzes',
      summary: 'Create a lesson or course quiz.',
      tags: ['Courses'],
      request: { body: body(quizInput) },
      responses: success(v.versioned),
    }),
    async (c) => {
      return c.json(await saveQuiz(c.req.valid('json')), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/quizzes/{id}',
      summary: 'Replace the quiz and advance its grading version.',
      tags: ['Courses'],
      request: { params: idParams, body: body(quizInput.extend({ version: z.int().positive() })) },
      responses: success(v.versioned),
    }),
    async (c) => {
      const input = c.req.valid('json');
      return c.json(
        await saveQuiz(input, { id: c.req.valid('param').id, version: input.version }),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/quizzes/{id}',
      summary: 'Remove a quiz and its attempt history.',
      tags: ['Courses'],
      request: {
        params: idParams,
        query: z.object({ version: z.coerce.number().int().positive() }),
      },
      responses: success(flag),
    }),
    async (c) => {
      await deleteQuiz(c.req.valid('param').id, c.req.valid('query').version);
      return c.json({ ok: true as const }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/events/series',
      summary: 'List editable event series, including course-only events.',
      tags: ['Courses'],
      request: {},
      responses: success(z.array(eventInput.extend({ id, version: z.int() }))),
    }),
    async (c) => {
      return c.json(await adminEvents(), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/events',
      summary: 'Create an event series and schedule its reminders in the same transaction.',
      tags: ['Courses'],
      request: { body: body(eventInput) },
      responses: success(v.versioned),
    }),
    async (c) => {
      return c.json(await saveEvent(c.req.valid('json')), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/events/{id}',
      summary: 'Replace the event series and reschedule reminders.',
      tags: ['Courses'],
      request: { params: idParams, body: body(eventInput.extend({ version: z.int().positive() })) },
      responses: success(v.versioned),
    }),
    async (c) => {
      const input = c.req.valid('json');
      return c.json(
        await saveEvent(input, { id: c.req.valid('param').id, version: input.version }),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/events/{id}',
      summary: 'Remove an event. Outstanding reminder jobs become no-ops.',
      tags: ['Courses'],
      request: {
        params: idParams,
        query: z.object({ version: z.coerce.number().int().positive() }),
      },
      responses: success(flag),
    }),
    async (c) => {
      await deleteEvent(c.req.valid('param').id, c.req.valid('query').version);
      return c.json({ ok: true as const }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/announcements',
      summary:
        'Broadcast to all accounts, one course’s active learners, or one user. Choose at most one target.',
      tags: ['Courses'],
      request: {
        query: localeQuery,
        body: body(
          z
            .object({
              id,
              titles: textCopy.refine((c) => !!(c.en || c.he)),
              courseId: id.optional(),
              userId: z.string().min(1).max(255).optional(),
              groupId: id.optional(),
            })
            .refine((x) => [x.courseId, x.userId, x.groupId].filter(Boolean).length <= 1),
        ),
      },
      responses: success(z.object({ recipients: z.int() })),
    }),
    async (c) => {
      return c.json(
        await announce(c.req.valid('json'), await language(c.req.valid('query').locale)),
        200,
      );
    },
  );

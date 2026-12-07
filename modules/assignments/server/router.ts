import { createRoute, z } from '@hono/zod-openapi';
import { errors, router } from '../../../platform/http/router';
import { currentUser } from '../../accounts';
import { mutation } from '../../learning';
import {
  taskInput,
  submissionInput,
  assessment,
  saveAssignment,
  submit,
  reviewSubmission,
  downloadSubmission,
} from './service';
export const routes = router()
  .route(
    '/',
    mutation('/task', z.object({ lessonId: z.uuid(), task: taskInput }), async (tx, actor, i) => {
      await saveAssignment(tx, actor, i.lessonId, i.task);
    }),
  )
  .route(
    '/',
    mutation(
      '/submit',
      z.object({ lessonId: z.uuid(), submission: submissionInput }),
      async (tx, actor, i) => {
        await submit(tx, actor, i.lessonId, i.submission);
      },
    ),
  )
  .route(
    '/',
    mutation('/assess', z.object({ id: z.uuid(), assessment }), async (tx, actor, i) => {
      await reviewSubmission(tx, actor, i.id, i.assessment);
    }),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/files/{id}',
      request: { params: z.object({ id: z.uuid() }) },
      responses: {
        200: {
          description: 'Submission attachment',
          content: { 'application/octet-stream': { schema: z.string() } },
        },
        ...errors,
      },
    }),
    async (c) => {
      const file = await downloadSubmission(
        await currentUser(c.req.raw.headers),
        c.req.valid('param').id,
      );
      return new Response(new Uint8Array(file.data), {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
        },
      });
    },
  );

import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { toggleDiscussion, postComment, changeComment } from './service';
export const routes = router()
  .route(
    '/',
    mutation(
      '/course',
      z.object({ courseId: z.uuid(), enabled: z.boolean() }),
      async (tx, actor, input) => {
        await toggleDiscussion(tx, actor, input.courseId, input.enabled);
      },
    ),
  )
  .route(
    '/',
    mutation(
      '/post',
      z.object({
        lessonId: z.uuid(),
        body: z.string().trim().min(1).max(8000),
        parentId: z.uuid().nullable(),
      }),
      async (tx, actor, input) => {
        await postComment(tx, actor, input.lessonId, input.body, input.parentId);
      },
    ),
  )
  .route(
    '/',
    mutation(
      '/comment',
      z.object({
        lessonId: z.uuid(),
        id: z.uuid(),
        action: z.enum(['edit', 'delete', 'hide', 'restore', 'report']),
        body: z.string().trim().min(1).max(8000).optional(),
      }),
      async (tx, actor, input) => {
        await changeComment(tx, actor, input.lessonId, input.id, input.action, input.body);
      },
    ),
  );

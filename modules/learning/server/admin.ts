import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from './mutation';
import { setInstructor } from './access';
export const adminRoutes = router().route(
  '/',
  mutation(
    '/instructor',
    z.object({ courseId: z.uuid(), userId: z.string().min(1).max(255), assigned: z.boolean() }),
    async (tx, actor, input) => {
      await setInstructor(tx, actor, input.courseId, input.userId, input.assigned);
    },
  ),
);

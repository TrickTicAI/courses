import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { createGroup, setGroupCourse, setMembership } from './service';
export const adminRoutes = router()
  .route(
    '/',
    mutation(
      '/create',
      z.object({ name: z.string().trim().min(1).max(150) }),
      async (tx, actor, input) => {
        await createGroup(tx, actor, input.name);
      },
    ),
  )
  .route(
    '/',
    mutation(
      '/member',
      z.object({ groupId: z.uuid(), userId: z.string().min(1).max(255), add: z.boolean() }),
      async (tx, actor, input) => {
        await setMembership(tx, actor, input.groupId, input.userId, input.add);
      },
    ),
  )
  .route(
    '/',
    mutation(
      '/grant',
      z.object({
        groupId: z.uuid(),
        courseId: z.uuid(),
        startsAt: z.iso.datetime().nullable(),
        add: z.boolean(),
      }),
      async (tx, actor, input) => {
        await setGroupCourse(
          tx,
          actor,
          input.groupId,
          input.courseId,
          input.startsAt ? new Date(input.startsAt) : null,
          input.add,
        );
      },
    ),
  );

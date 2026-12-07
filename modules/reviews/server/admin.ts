import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { setReviewsPublic, hideReview } from './service';
export const adminRoutes = router()
  .route(
    '/',
    mutation(
      '/visibility',
      z.object({ enabled: z.boolean() }),
      async (tx, actor, input) => {
        await setReviewsPublic(tx, actor, input.enabled);
      },
      true,
    ),
  )
  .route(
    '/',
    mutation(
      '/moderate',
      z.object({ courseId: z.uuid(), userId: z.string(), hidden: z.boolean() }),
      async (tx, actor, input) => {
        await hideReview(tx, actor, input.courseId, input.userId, input.hidden);
      },
      true,
    ),
  );

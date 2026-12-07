import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { rate, ratingInput } from './service';
export const routes = router().route(
  '/',
  mutation(
    '/rate',
    z.object({ courseId: z.uuid(), review: ratingInput }),
    async (tx, actor, input) => {
      await rate(tx, actor, input.courseId, input.review);
    },
    true,
  ),
);

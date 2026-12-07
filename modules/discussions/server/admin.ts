import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { toggleDiscussion } from './service';
export const adminRoutes = router().route(
  '/',
  mutation('/site', z.object({ enabled: z.boolean() }), async (tx, actor, input) => {
    await toggleDiscussion(tx, actor, null, input.enabled);
  }),
);

import { createRoute, z } from '@hono/zod-openapi';
import { router, json } from '../../../platform/http/router';
export const adminRoutes = router().openapi(
  createRoute({
    method: 'get',
    path: '/status',
    responses: { 200: json(z.object({ authorized: z.boolean() }), 'Module administrator') },
  }),
  (c) => c.json({ authorized: true }, 200),
);

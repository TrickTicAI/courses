import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { unsubscribe } from './service';
export const routes = router().openapi(
  createRoute({
    method: 'post',
    path: '/unsubscribe',
    request: { body: body(z.object({ token: z.string().max(2048) })) },
    responses: { ...errors, 200: json(z.object({ ok: z.literal(true) }), 'Unsubscribed') },
  }),
  async (c) => {
    await unsubscribe(c.req.valid('json').token);
    return c.json({ ok: true as const }, 200);
  },
);

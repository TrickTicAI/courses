import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { broadcast } from './model';
import { queueBroadcast, saveMailGroup } from './service';
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'put',
      path: '/groups',
      request: {
        body: body(
          z.object({
            name: z.string().trim().min(1).max(100),
            emails: z.array(z.email()).min(1).max(5000),
          }),
        ),
      },
      responses: { ...errors, 200: json(z.object({ id: z.uuid() }), 'Saved recipient group') },
    }),
    async (c) => {
      const { name, emails } = c.req.valid('json');
      return c.json(await saveMailGroup(c.req.raw.headers, name, emails), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/send',
      request: { body: body(broadcast.extend({ test: z.boolean() })) },
      responses: { ...errors, 200: json(z.object({ ok: z.literal(true) }), 'Accepted') },
    }),
    async (c) => {
      const { test, ...input } = c.req.valid('json');
      await queueBroadcast(c.req.raw.headers, input, test);
      return c.json({ ok: true as const }, 200);
    },
  );

import { createRoute, z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { done, exported } from './router';
import { erasePerson, personalExport } from './service';
const params = z.object({ id: z.string().min(1).max(128) });
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'get',
      path: '/users/{id}/export',
      request: { params },
      responses: exported,
    }),
    async (c) => {
      c.header('Content-Disposition', 'attachment; filename="personal-data.json"');
      return c.json(await personalExport(c.req.raw.headers, c.req.valid('param').id), 200);
    },
  )
  .openapi(
    createRoute({ method: 'delete', path: '/users/{id}', request: { params }, responses: done }),
    async (c) => {
      await erasePerson(c.req.raw.headers, c.req.valid('param').id);
      return c.json({ ok: true as const }, 200);
    },
  );

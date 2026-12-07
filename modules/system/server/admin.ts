import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { setSetting } from '../../../platform/settings';
import { getBoss } from '../../../platform/jobs';
import { readHealth, supportBundle } from './health';

const patched = z.object({ enabled: z.boolean() });
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'post',
      path: '/updates',
      request: { body: body(patched) },
      responses: { ...errors, 200: json(patched, 'Update checks') },
    }),
    async (c) => {
      const choice = c.req.valid('json');
      await setSetting('system.checkUpdates', choice.enabled);
      return c.json(choice, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/retry',
      request: {
        body: body(
          z.object({
            id: z.uuid(),
            name: z.string().regex(/^(?!platform\.dead$)[a-z][a-z0-9-]*\.[a-z0-9-]+$/),
          }),
        ),
      },
      responses: {
        ...errors,
        200: json(z.object({ retried: z.boolean() }), 'Failed job requeued'),
      },
    }),
    async (c) => {
      const { id, name } = c.req.valid('json');
      const boss = await getBoss();
      const info = await boss.getJobById(name, id);
      const retried = info?.state === 'failed' && (await boss.retry(name, id)).affected === 1;
      return c.json({ retried }, 200);
    },
  )
  .get('/support', async (c) => {
    c.header('Content-Disposition', 'attachment; filename="courses-system.json"');
    return c.json(supportBundle(await readHealth()));
  });

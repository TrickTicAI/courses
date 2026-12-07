import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { ok, locale } from '../../accounts';
import { ownerSettings, update } from './model';
import { ownerSite, save, testMail } from './service';
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: {
        ...errors,
        200: json(ownerSettings, 'Editable site settings (masked credentials)'),
      },
    }),
    async (c) => c.json(await ownerSite(c.req.raw.headers), 200),
  )
  .openapi(
    createRoute({
      method: 'patch',
      path: '/',
      request: { body: body(update) },
      responses: { ...errors, 200: json(ok, 'Settings saved') },
    }),
    async (c) => c.json(await save(c.req.raw.headers, c.req.valid('json')), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/test-email',
      request: { body: body(z.object({ to: z.email(), locale }).strict()) },
      responses: {
        ...errors,
        200: json(z.object({ status: z.literal('sent') }), 'SMTP accepted message'),
      },
    }),
    async (c) => {
      const i = c.req.valid('json');
      return c.json(await testMail(c.req.raw.headers, i.to, i.locale), 200);
    },
  );

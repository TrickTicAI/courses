import { createRoute, z } from '@hono/zod-openapi';
import { interfaceLanguage } from '../../../platform/i18n/schema';
import { router, json } from '../../../platform/http/router';
import { getSetting } from '../../../platform/settings';
export const routes = router().openapi(
  createRoute({
    method: 'get',
    path: '/status/{locale}',
    request: { params: z.object({ locale: interfaceLanguage }) },
    responses: { 200: json(z.object({ enabled: z.boolean() }), 'Module availability') },
  }),
  async (c) => c.json({ enabled: await getSetting('sample.enabled') }, 200),
);

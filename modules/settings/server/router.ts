import { createRoute } from '@hono/zod-openapi';
import { errors, json, router } from '../../../platform/http/router';
import { publicSite } from './model';
import { site } from './service';
export const routes = router().openapi(
  createRoute({
    method: 'get',
    path: '/site',
    responses: { ...errors, 200: json(publicSite, 'Public site configuration') },
  }),
  async (c) => c.json(await site(), 200),
);

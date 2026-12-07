import { createRoute, z } from '@hono/zod-openapi';
import { router, body, json, errors } from '../../../platform/http/router';
import { getSetting, setSetting } from '../../../platform/settings';
import { administrative, audit } from '../../accounts';
import { draft, providerConfig, request, review } from '../model';
import { complete, providerStatus } from './provider';
import { generate, apply } from './writing';
const ok = z.object({ ok: z.boolean() });
const status = z.object({
  configured: z.boolean(),
  provider: z.string().nullable(),
  model: z.string(),
  address: z.string(),
  requests: z.number(),
  tokens: z.number(),
});
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'get',
      path: '/status',
      responses: {
        200: json(z.object({ configured: z.boolean() }), 'Writing availability'),
        ...errors,
      },
    }),
    async (c) => c.json({ configured: !!(await getSetting('ai-writing.provider')) }, 200),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/provider',
      responses: { 200: json(status, 'Connection and usage this UTC month'), ...errors },
    }),
    async (c) =>
      c.json(await administrative(c.req.raw.headers, true, (tx) => providerStatus(tx)), 200),
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/provider',
      request: { body: body(providerConfig.nullable()) },
      responses: { 200: json(ok, 'Connection saved'), ...errors },
    }),
    async (c) =>
      c.json(
        await administrative(c.req.raw.headers, true, async (tx, actor) => {
          await setSetting('ai-writing.provider', c.req.valid('json'), tx);
          await audit(tx, actor.id, 'ai.provider.updated', 'ai-writing');
          return { ok: true };
        }),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/verify',
      responses: { 200: json(ok, 'Model responded'), ...errors },
    }),
    async (c) => {
      await administrative(c.req.raw.headers, true, async () => true);
      await complete('Reply with OK.');
      return c.json({ ok: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/generate',
      request: { body: body(request) },
      responses: {
        200: json(z.object({ revision: z.number(), draft }), 'Editable suggestion'),
        ...errors,
      },
    }),
    async (c) => c.json(await generate(c.req.valid('json')), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/apply',
      request: { body: body(review) },
      responses: { 200: json(ok, 'Reviewed draft saved'), ...errors },
    }),
    async (c) => c.json(await apply(c.req.valid('json')), 200),
  );

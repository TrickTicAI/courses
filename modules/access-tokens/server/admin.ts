import { createRoute, z } from '@hono/zod-openapi';
import { body, json, router, errors } from '../../../platform/http/router';
import { permission, tokenInput } from '../model';
import { issueToken, listTokens, revokeToken } from './service';

const date = z.iso.datetime().nullable();
const token = z.object({
  id: z.uuid(),
  name: z.string(),
  permissions: z.array(permission),
  expiresAt: date,
  revokedAt: date,
  lastUsedAt: date,
});
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: { 200: json(z.array(token), 'Your access tokens'), ...errors },
    }),
    async (c) =>
      c.json(
        (await listTokens(c.req.raw.headers)).map((t) => ({
          ...t,
          expiresAt: t.expiresAt?.toISOString() ?? null,
          revokedAt: t.revokedAt?.toISOString() ?? null,
          lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
        })),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      request: { body: body(tokenInput) },
      responses: {
        201: json(z.object({ id: z.uuid(), secret: z.string() }), 'Token shown once'),
        ...errors,
      },
    }),
    async (c) => c.json(await issueToken(c.req.raw.headers, c.req.valid('json')), 201),
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      request: { params: z.object({ id: z.uuid() }) },
      responses: { 200: json(z.object({ ok: z.boolean() }), 'Revoked'), ...errors },
    }),
    async (c) => c.json(await revokeToken(c.req.raw.headers, c.req.valid('param').id), 200),
  );

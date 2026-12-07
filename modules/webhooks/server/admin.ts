import { createRoute, z } from '@hono/zod-openapi';
import { router, body, json, errors } from '../../../platform/http/router';
import { subscriptionInput, eventName } from '../model';
import { overview, register, enable, resend } from './service';
const params = z.object({ id: z.uuid() });
const report = z.object({
  endpoints: z.array(subscriptionInput.extend({ id: z.uuid(), enabled: z.boolean() })),
  deliveries: z.array(
    z.object({
      id: z.uuid(),
      endpointId: z.uuid(),
      event: eventName,
      status: z.string(),
      at: z.iso.datetime(),
      attempts: z.array(
        z.object({ at: z.iso.datetime(), httpStatus: z.number().nullable(), response: z.string() }),
      ),
    }),
  ),
});
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: { 200: json(report, 'Subscriptions and recent deliveries'), ...errors },
    }),
    async (c) => c.json(await overview(c.req.raw.headers), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      request: { body: body(subscriptionInput) },
      responses: {
        201: json(params.extend({ secret: z.string() }), 'Signing secret shown once'),
        ...errors,
      },
    }),
    async (c) => c.json(await register(c.req.raw.headers, c.req.valid('json')), 201),
  )
  .openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      request: { params, body: body(z.object({ enabled: z.boolean() })) },
      responses: { 200: json(z.object({ ok: z.boolean() }), 'Updated'), ...errors },
    }),
    async (c) =>
      c.json(
        await enable(c.req.raw.headers, c.req.valid('param').id, c.req.valid('json').enabled),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/deliveries/{id}/resend',
      request: { params },
      responses: { 201: json(params, 'Replay queued'), ...errors },
    }),
    async (c) => c.json(await resend(c.req.raw.headers, c.req.valid('param').id), 201),
  );

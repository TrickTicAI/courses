import { createRoute, z } from '@hono/zod-openapi';
import { json } from '../../../platform/http/router';
import { body, commerceRouter, errors } from '../../orders';
import { couponInput, createCoupon, listCoupons } from './service';
const item = z.object({
  code: z.string(),
  courseId: z.uuid().nullable(),
  kind: z.enum(['percent', 'fixed']),
  value: z.int(),
  currency: z.string().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  maxUses: z.int().nullable(),
  used: z.int(),
  reserved: z.int(),
});
export const adminRoutes = commerceRouter()
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      request: { body: body(couponInput) },
      responses: { 201: json(z.object({ code: z.string() }), 'Created'), ...errors },
    }),
    async (c) => {
      const input = c.req.valid('json');
      await createCoupon(input);
      return c.json({ code: input.code }, 201);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      request: {
        query: z.object({
          limit: z.coerce.number().int().min(1).max(100).default(50),
          offset: z.coerce.number().int().min(0).default(0),
        }),
      },
      responses: { 200: json(z.object({ items: z.array(item) }), 'Coupon usage'), ...errors },
    }),
    async (c) => {
      const { limit, offset } = c.req.valid('query');
      return c.json({ items: await listCoupons(limit, offset) }, 200);
    },
  );

import { createRoute, z } from '@hono/zod-openapi';
import { json } from '../../../platform/http/router';
import { commerceRouter, errors, orderView, orderDetail } from '../index';
import { detail, exportOrders, filterSchema, listOrders } from './service';

export const adminRoutes = commerceRouter()
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      request: {
        query: filterSchema.extend({
          limit: z.coerce.number().int().min(1).max(100).default(50),
          offset: z.coerce.number().int().min(0).default(0),
        }),
      },
      responses: {
        200: json(z.object({ items: z.array(orderView), hasMore: z.boolean() }), 'Filtered orders'),
        ...errors,
      },
    }),
    async (c) => {
      const { limit, offset, ...filter } = c.req.valid('query');
      return c.json(await listOrders(filter, limit, offset), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/export',
      request: { query: filterSchema },
      responses: {
        200: {
          description: 'All filtered orders (UTF-8, CSV)',
          content: { 'text/csv': { schema: z.string() } },
        },
        ...errors,
      },
    }),
    (c) => {
      return c.body(exportOrders(c.req.valid('query')), 200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="orders.csv"',
        'Cache-Control': 'no-store',
      });
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/{orderId}',
      request: { params: z.object({ orderId: z.uuid() }) },
      responses: {
        200: json(orderDetail, 'Order history'),
        ...errors,
      },
    }),
    async (c) => c.json(await detail(c.req.valid('param').orderId), 200),
  );

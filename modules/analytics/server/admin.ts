import { createRoute, z } from '@hono/zod-openapi';
import { json } from '../../../platform/http/router';
import { commerceRouter, dateFilters, errors, validatePeriod } from '../../orders';
import { analytics } from './service';
import { analyticsView } from '../index';
export const adminRoutes = commerceRouter().openapi(
  createRoute({
    method: 'get',
    path: '/overview',
    request: { query: dateFilters.extend({ groupId: z.uuid().optional() }) },
    responses: {
      200: json(analyticsView, 'Revenue and learning metrics'),
      ...errors,
    },
  }),
  async (c) => {
    const q = c.req.valid('query'),
      to = q.to ? new Date(q.to) : new Date(),
      from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 86400000);
    validatePeriod(from.toISOString(), to.toISOString());
    return c.json(await analytics({ from, to, courseId: q.courseId, groupId: q.groupId }), 200);
  },
);

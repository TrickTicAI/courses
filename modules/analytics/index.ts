import { z } from '@hono/zod-openapi';
export { analytics } from './server/service';

const metric = z.object({ enrolments: z.int(), activeLearners: z.int(), completions: z.int() });
export const analyticsView = metric.extend({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  orders: z.int(),
  selling: z.object({
            sales: z.array(
              z.object({
                currency: z.string(),
                net: z.number(),
                tax: z.number(),
                total: z.number(),
                bundles: z.int(),
                plans: z.int(),
                affiliateSales: z.int(),
                recovered: z.int(),
              }),
            ),
            subscriptions: z.array(
              z.object({ currency: z.string(), active: z.int(), churn: z.int(), mrr: z.number() }),
            ),
          }),
  revenue: z.array(z.object({ day: z.iso.date(), currency: z.string(), amountMinor: z.int() })),
  courses: z.array(
    metric.extend({
      courseId: z.uuid(),
      title: z.string(),
      cohortCompleted: z.int(),
      completionRate: z.number().nullable(),
    }),
  ),
  lessons: z.array(
    z.object({
      courseId: z.uuid(),
      lessonId: z.uuid(),
      title: z.string(),
      sectionPosition: z.int(),
      lessonPosition: z.int(),
      reached: z.int(),
      completed: z.int(),
      cohortCompleted: z.int(),
      dropOff: z.int(),
      dropOffRate: z.number().nullable(),
    }),
  ),
});

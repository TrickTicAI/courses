import { z } from '@hono/zod-openapi';
import { localeSchema } from '../../orders';
export const accessInput = z.object({
  courseId: z.uuid(),
  email: z.email().max(254),
  locale: localeSchema.optional(),
  expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

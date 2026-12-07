import { z } from '@hono/zod-openapi';
import { permissions } from './permissions';
export type { Permission } from './permissions';

export const permission = z.enum(permissions);
export const tokenInput = z
  .object({
    name: z.string().trim().min(1).max(80),
    permissions: z.array(permission).min(1).max(5),
    expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict();

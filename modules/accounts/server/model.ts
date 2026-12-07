import { interfaceLanguage } from '../../../platform/i18n/schema';
import { z } from '@hono/zod-openapi';
export const locale = interfaceLanguage;
export const role = z.enum(['owner', 'admin', 'instructor', 'learner']);
export const theme = z.enum(['system', 'light', 'dark']);
export const email = z.email().max(254).toLowerCase();
export const password = z.string().min(8).max(128);
export const name = z.string().trim().min(1).max(120);
export const credentials = z.object({ email, name, password }).strict();
export const registerInput = credentials.extend({
  locale,
  code: z.string().min(1).max(256).optional(),
});
export const person = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role,
  emailVerified: z.boolean(),
  banned: z.boolean(),
});
export const profile = person.extend({ locale, theme });
export const inviteInput = z
  .object({
    role: role.default('learner'),
    email: email.optional(),
    courseId: z.uuid().optional(),
    locale,
    days: z.int().min(1).max(30).default(7),
    sendEmail: z.boolean().default(false),
  })
  .strict();
export const invite = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  role,
  courseId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  usedAt: z.iso.datetime().nullable(),
  revokedAt: z.iso.datetime().nullable(),
});
export const link = z.object({ code: z.string(), url: z.url() });
export const ok = z.object({ ok: z.literal(true) });
export const idParam = z.object({ id: z.string().min(1).max(128) });
export const page = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
});
export type Locale = z.infer<typeof locale>;
export type Role = z.infer<typeof role>;

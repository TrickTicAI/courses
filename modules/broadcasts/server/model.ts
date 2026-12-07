import { z } from '@hono/zod-openapi';
export const broadcast = z.object({
  id: z.uuid(),
  locale: z.string().min(2).max(35),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(40000),
  audience: z.union([
    z.literal('all'),
    z
      .string()
      .regex(/^(course|group):[0-9a-f-]+$/)
      .refine((v) => z.uuid().safeParse(v.split(':')[1]).success),
  ]),
  startsAt: z.iso.datetime().nullable(),
});
export type Broadcast = z.infer<typeof broadcast>;

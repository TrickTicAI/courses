import { interfaceLanguage } from '../../platform/i18n/schema';
import { z } from 'zod';
export const providerConfig = z
  .object({
    provider: z.enum(['anthropic', 'openai', 'compatible']),
    model: z.string().trim().min(1).max(200),
    address: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .optional(),
    key: z.string().max(4096),
  })
  .superRefine((v, c) => {
    if (v.provider !== 'compatible' && !v.key.trim())
      c.addIssue({ code: 'custom', message: 'Key required', path: ['key'] });
    const base = URL.parse(v.address ?? '');
    if (
      v.provider === 'compatible' &&
      (!base ||
        !/^https?:$/.test(base.protocol) ||
        base.username ||
        base.password ||
        base.search ||
        base.hash)
    )
      c.addIssue({ code: 'custom', message: 'Base URL required', path: ['address'] });
  });
export const task = z.enum(['outline', 'lesson', 'quiz', 'translate']);
export const draft = z.object({
  title: z.string().trim().min(1).max(200),
  entries: z.array(z.object({ heading: z.string().max(200), body: z.string().max(8000) })).max(200),
});
export const request = z.object({
  courseId: z.uuid(),
  task,
  notes: z.string().max(8000).default(''),
  lessonId: z.uuid().optional(),
  targetLocale: interfaceLanguage.optional(),
});
export const review = request.omit({ notes: true }).extend({ revision: z.int().positive(), draft });
export type Draft = z.infer<typeof draft>;

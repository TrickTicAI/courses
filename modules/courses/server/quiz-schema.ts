import { z } from '@hono/zod-openapi';
import { id, textCopy, storedText } from './content';
const label = textCopy.refine((c) => Object.values(c).some(Boolean));
const base = { id, prompt: label };
const option = z.object({ id, label });
const choices = z
  .array(option)
  .min(2)
  .max(20)
  .refine((a) => new Set(a.map((o) => o.id)).size === a.length);
const question = z
  .discriminatedUnion('type', [
    z.object({ ...base, type: z.literal('choice'), options: choices, correct: id }),
    z.object({
      ...base,
      type: z.literal('multiple'),
      options: choices,
      correct: z.array(id).min(1).max(20),
    }),
    z.object({ ...base, type: z.literal('boolean'), correct: z.boolean() }),
    z.object({
      ...base,
      type: z.literal('short'),
      accepted: z.array(storedText.trim().min(1).max(500)).min(1).max(50),
    }),
  ])
  .refine((q) => {
    if (q.type !== 'choice' && q.type !== 'multiple') return true;
    const keys = Array.isArray(q.correct) ? q.correct : [q.correct];
    return (
      new Set(keys).size === keys.length && keys.every((k) => q.options.some((o) => o.id === k))
    );
  });
export const quizInput = z.object({
  courseId: id,
  lessonId: id.nullable(),
  titles: label,
  required: z.boolean(),
  passMark: z.int().min(1).max(100),
  attemptLimit: z.int().min(1).max(100),
  questions: z
    .array(question)
    .min(1)
    .max(100)
    .refine((a) => new Set(a.map((q) => q.id)).size === a.length),
});
export type QuizInput = z.infer<typeof quizInput>;
export const answers = z.record(
  id,
  z.union([id, z.boolean(), z.string().max(500), z.array(id).max(20)]),
);
export function score(questions: QuizInput['questions'], submitted: z.infer<typeof answers>) {
  const normalize = (s: string) =>
    s.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
  const correct = questions.filter((q) => {
    const value = submitted[q.id];
    switch (q.type) {
      case 'short':
        return (
          typeof value === 'string' && q.accepted.some((a) => normalize(a) === normalize(value))
        );
      case 'multiple':
        return (
          Array.isArray(value) &&
          value.length === q.correct.length &&
          new Set(value).size === value.length &&
          value.every((v) => q.correct.includes(v))
        );
      default:
        return value === q.correct;
    }
  }).length;
  return {
    correct,
    total: questions.length,
    score: Math.floor((100 * correct) / questions.length),
  };
}

export const attemptView = z.object({
  id: z.uuid(),
  correct: z.int(),
  total: z.int(),
  score: z.int(),
  passed: z.boolean(),
  version: z.int(),
  createdAt: z.iso.datetime(),
});

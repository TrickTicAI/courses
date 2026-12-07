import { interfaceLanguage } from '../../../platform/i18n/schema';
import { z } from '@hono/zod-openapi';
import { resolveVideo } from '../shared/video-url';

export const locale = interfaceLanguage;
export type Locale = z.infer<typeof locale>;
export const id = z.uuid();
export const state = z.enum(['published', 'draft']);
// JSONB and PostgreSQL text require Unicode scalar values and reject NUL.
export const storedText = z
  .string()
  .refine((s) => !s.includes(String.fromCharCode(0)) && !/\p{Cs}/u.test(s));
export const title = storedText.trim().min(1).max(200);
export const httpsUrl = z
  .url({ protocol: /^https$/ })
  .max(2048)
  .refine((s) => {
    const u = URL.parse(s);
    return !!u && !u.username && !u.password && !/\s/u.test(s);
  });
export const textCopy = z.partialRecord(locale, title);
export type TextCopy = z.infer<typeof textCopy>;
export function localized<T>(copy: Partial<Record<Locale, T>>, language: Locale, fallback: Locale) {
  return copy[language] ?? copy[fallback] ?? copy.en ?? copy.he ?? Object.values<T | undefined>(copy)[0];
}

export { resolveVideo };
const plain = storedText.max(16000);
export const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: plain }).strict(),
  z.object({ type: z.literal('heading'), level: z.int().min(2).max(4), text: title }).strict(),
  z
    .object({
      type: z.literal('list'),
      ordered: z.boolean(),
      items: z.array(plain.max(2000)).max(100),
    })
    .strict(),
  z.object({ type: z.literal('image'), assetId: id, alt: storedText.max(500) }).strict(),
  z.object({ type: z.literal('link'), text: title, url: httpsUrl }).strict(),
  z
    .object({
      type: z.literal('code'),
      code: plain,
      language: z.string().regex(/^[a-z0-9+#.-]{0,24}$/i),
    })
    .strict(),
  z
    .object({ type: z.literal('callout'), tone: z.enum(['info', 'tip', 'warning']), text: plain })
    .strict(),
  z
    .object({ type: z.literal('video'), id, src: z.string().max(2048).refine((s) => !!resolveVideo(s)) })
    .strict(),
  z.object({ type: z.literal('attachment'), assetId: id, label: title }).strict(),
]);
export type Block = z.infer<typeof block>;
const blocks = z
  .array(block)
  .max(200)
  .refine((list) => {
    const keys = list.filter((b) => b.type === 'video').map((b) => b.id);
    return new Set(keys).size === keys.length;
  });
export const lessonCopy = z.object({ title, blocks });
export const courseCopy = z.object({ title, description: storedText.max(8000) });
const translations = <S extends z.ZodType>(schema: S) =>
  z.partialRecord(locale, schema);
export const lessonInput = z.object({
  id,
  status: state,
  preview: z.boolean(),
  translations: translations(lessonCopy.partial()),
});
export const sectionInput = z.object({
  id,
  status: state,
  titles: textCopy,
  lessons: z.array(lessonInput).max(500),
});
export const courseInput = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  status: z.enum(['draft', 'published', 'archived']),
  defaultLocale: locale,
  coverId: id.nullable(),
  translations: translations(courseCopy.partial()),
  sections: z.array(sectionInput).max(200),
});
export type CourseInput = z.infer<typeof courseInput>;
export const curriculum = courseInput.extend({ id, revision: z.int().min(1) });
export type Curriculum = z.infer<typeof curriculum>;
export const localeQuery = z.object({ locale: locale.optional() });
export const idParams = z.object({ id });
export const flag = z.object({ ok: z.literal(true) });

export function courseText(copy: CourseInput['translations'], lang: Locale, base: Locale) {
  return {
    title: copy[lang]?.title ?? copy[base]!.title!,
    description: copy[lang]?.description ?? copy[base]!.description!,
  };
}
export { lessonText } from '../shared/lesson-text';

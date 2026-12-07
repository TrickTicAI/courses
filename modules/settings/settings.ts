import { interfaceLanguage } from '../../platform/i18n/schema';
import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const language = interfaceLanguage;
export const mode = z.enum(['open', 'invitation', 'buyers']);
export const asset = z
  .url({ protocol: /^https?$/ })
  .max(2048)
  .nullable();
const span = z
  .object({
    text: z.string().max(4000),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    href: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .optional(),
  })
  .strict();
// A small rich-text format that can be rendered without accepting raw HTML.
export const document = z
  .array(
    z
      .object({ type: z.enum(['paragraph', 'heading', 'bullet']), spans: z.array(span).max(64) })
      .strict(),
  )
  .max(150)
  .refine(
    (blocks) =>
      blocks.reduce((n, b) => n + b.spans.reduce((m, s) => m + s.text.length, 0), 0) <= 80000,
  );
// Where learners turn for help: shown on the recovery pages and the sign-in page.
export const support = z
  .object({
    email: z.email().max(254).nullable(),
    url: asset,
  })
  .strict();
export const legalPage = z.enum(['terms', 'privacy', 'accessibility']);
const translated = z.object({ en: document, he: document }).catchall(document);
export const legal = z.object({
  terms: translated,
  privacy: translated,
  accessibility: translated,
});
const empty = { en: [], he: [] };
export const settings = {
  'settings.languages': setting(
    z
      .array(language)
      .min(1)
      .max(interfaceLanguage.options.length)
      .refine((v) => new Set(v).size === v.length),
    ['en', 'he'],
  ),
  'settings.logo': setting(asset, null),
  'settings.favicon': setting(asset, null),
  'settings.signupMode': setting(mode, 'open'),
  'settings.support': setting(support, { email: null, url: null }),
  'settings.legal': setting(legal, { terms: empty, privacy: empty, accessibility: empty }),
};

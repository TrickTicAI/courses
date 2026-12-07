import { z } from '@hono/zod-openapi';
import { coreSettings } from '../../../platform/settings/core';
import { asset, document, language, legal, legalPage, mode, settings, support } from '../settings';
const branding = z.object({
  name: z.string().trim().min(1).max(120),
  logo: asset,
  favicon: asset,
  brandColor: coreSettings['site.brandColor'].schema,
});
const region = z
  .object({
    languages: settings['settings.languages'].schema,
    defaultLanguage: language,
    currency: coreSettings['site.currency'].schema,
  })
  .refine((r) => r.languages.includes(r.defaultLanguage));
const signup = z.object({ mode, confirmEmail: z.boolean() });
export const publicSite = z.object({
  branding,
  region,
  signup,
  support,
  legal,
  integrations: z.object({ google: z.boolean(), smtp: z.boolean(), stripe: z.boolean() }),
});
export const update = z.discriminatedUnion('section', [
  z.object({ section: z.literal('branding'), value: branding }).strict(),
  z.object({ section: z.literal('region'), value: region }).strict(),
  z.object({ section: z.literal('signup'), value: signup }).strict(),
  z.object({ section: z.literal('support'), value: support }).strict(),
  z
    .object({ section: z.literal('legal'), page: legalPage, locale: language, value: document })
    .strict(),
  z.object({ section: z.literal('smtp'), value: coreSettings['email.smtp'].schema }).strict(),
  z.object({ section: z.literal('google'), value: coreSettings['auth.google'].schema }).strict(),
  z
    .object({ section: z.literal('stripe'), value: coreSettings['payments.stripe'].schema })
    .strict(),
]);
export const ownerSettings = publicSite.extend({
  integrations: z.object({ google: z.boolean(), smtp: z.boolean(), stripe: z.boolean(), grow: z.boolean() }),
  smtp: z
    .object({
      host: z.string(),
      port: z.number(),
      from: z.string(),
      tls: z.enum(['starttls', 'implicit']),
      user: z.string().nullable(),
    })
    .nullable(),
  googleClientId: z.string().nullable(),
});

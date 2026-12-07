import { interfaceLanguage } from '../i18n/schema';
import { z } from 'zod';
import { setting } from './definition';
import { isProxyEntry, trustedProxiesFromEnvironment } from '../auth/client-address';
export const coreSettings = {
  'site.name': setting(z.string().trim().min(1), 'TrickTic Courses'),
  'site.locale': setting(interfaceLanguage, 'en'),
  /** The one brand colour; @platform/ui derives every shade and text colour from it. */
  // design-tokens-ignore: the setting's default is the design system's default brand colour
  'site.brandColor': setting(z.string().regex(/^#[0-9a-fA-F]{6}$/), '#0f7b6c'),
  'site.currency': setting(z.string().regex(/^[A-Z]{3}$/), 'USD'),
  'auth.signup': setting(z.boolean(), !process.env.SETUP_CODE),
  'auth.confirmEmail': setting(z.boolean(), false),
  // The installer's HTTPS proxy sets TRUSTED_PROXIES; an owner can still override it here.
  'auth.trustedProxies': setting(z.array(z.string().refine(isProxyEntry)), trustedProxiesFromEnvironment()),
  'auth.google': setting(
    z.object({ clientId: z.string().min(1), clientSecret: z.string().min(1) }).nullable(),
    null,
    true,
  ),
  'email.smtp': setting(
    z
      .object({
        host: z.string().min(1),
        port: z.int().min(1).max(65535),
        tls: z.enum(['starttls', 'implicit']),
        from: z.email(),
        auth: z.object({ user: z.string(), pass: z.string() }).optional(),
      })
      .nullable(),
    null,
    true,
  ),
  'payments.stripe': setting(
    z.object({ secretKey: z.string().min(1), webhookSecret: z.string().min(1) }).nullable(),
    null,
    true,
  ),
};

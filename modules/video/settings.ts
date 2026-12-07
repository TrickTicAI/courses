import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
const secret = z.string().trim().min(1).max(16384);
export const providerNames = ['bunny', 'mux', 'cloudflare'] as const;
export const providerName = z.enum(providerNames);
export const credentials = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('bunny'),
    library: z.string().regex(/^\d+$/),
    hostname: z.string().regex(/^[a-z0-9-]+\.b-cdn\.net$/),
    apiKey: secret,
    signingKey: secret,
  }),
  z.object({
    provider: z.literal('mux'),
    tokenId: secret,
    apiKey: secret,
    keyId: secret,
    signingKey: secret,
  }),
  z.object({
    provider: z.literal('cloudflare'),
    account: z.string().regex(/^[a-f0-9]{32}$/),
    hostname: z.string().regex(/^customer-[a-z0-9-]+\.cloudflarestream\.com$/),
    apiKey: secret,
  }),
]);
export type Credentials = z.infer<typeof credentials>;
export type Provider = z.infer<typeof providerName>;
export const settings = {
  'video.bunny': setting(credentials.nullable(), null, true),
  'video.mux': setting(credentials.nullable(), null, true),
  'video.cloudflare': setting(credentials.nullable(), null, true),
};

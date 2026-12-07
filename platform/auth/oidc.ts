import { createHash } from 'node:crypto';
import { z } from 'zod';
export const oidcConfig = z.object({
  name: z.string().trim().min(1).max(80),
  issuer: z
    .url()
    .max(2048)
    .refine((value) => {
      const u = new URL(value);
      return (
        !u.search &&
        !u.hash &&
        !u.username &&
        !u.password &&
        (u.protocol === 'https:' ||
          (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)))
      );
    })
    .transform((v) => v.replace(/\/$/, '')),
  clientId: z.string().trim().min(1).max(512),
  clientSecret: z.string().min(1).max(2048),
});
export const providerId = (issuer: string) =>
  'oidc-' + createHash('sha256').update(issuer).digest('hex').slice(0, 24);

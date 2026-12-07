import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const backend = z.enum(['local', 's3']);
export const s3Settings = z.object({
  endpoint: z.url({ protocol: /^https?$/ }).refine((value) => {
    const u = new URL(value);
    return !u.username && !u.password && !u.search && !u.hash;
  }),
  bucket: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/),
  region: z.string().regex(/^[a-z0-9-]{1,64}$/),
  accessKeyId: z.string().min(1).max(512),
  secretAccessKey: z.string().min(1).max(4096),
});
export const settings = {
  'storage.backend': setting(backend, 'local'),
  'storage.s3': setting(s3Settings.nullable(), null, true),
};

import { z } from 'zod';
import { setting } from '../../platform/settings/definition';

export const settings = {
  'system.checkUpdates': setting(z.boolean(), true),
  'system.release': setting(
    z.object({
      attempted: z.number(),
      latest: z.string().nullable(),
      unavailable: z.boolean(),
    }),
    { attempted: 0, latest: null, unavailable: false },
  ),
  'system.mail': setting(z.object({ ok: z.boolean(), at: z.number() }).nullable(), null),
  'system.httpError': setting(z.number().nullable(), null),
  'system.backup': setting(
    z
      .object({
        enabledAt: z.number(),
        lastSuccess: z.number().nullable(),
        failedAt: z.number().nullable(),
      })
      .nullable(),
    null,
  ),
  'system.backupAlert': setting(z.number(), 0),
};

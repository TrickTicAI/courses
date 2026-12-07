import { z } from '@hono/zod-openapi';
import { router } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { kinds } from '../db/schema';
import { setChoice } from './preferences';
export const routes = router().route(
  '/',
  mutation(
    '/preference',
    z.object({ kind: z.enum(kinds), enabled: z.boolean() }),
    async (tx, actor, input) => {
      await setChoice(tx, actor, input.kind, input.enabled);
    },
  ),
);

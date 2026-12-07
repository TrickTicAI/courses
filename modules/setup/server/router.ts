import { isLocale } from '../../../platform/i18n/locales';
import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, router, json } from '../../../platform/http/router';
import { limitRequest } from '../../../platform/auth/rate-limit';
import { credentials, ok } from '../../accounts';
import { claim, complete, setupStatus } from './service';
export const routes = router()
  .openapi(
    createRoute({
      method: 'get',
      path: '/status',
      responses: {
        ...errors,
        200: json(
          z.object({
            state: z.enum(['unclaimed', 'claimed', 'completed']),
            codeConfigured: z.boolean(),
            ownerEmailLocked: z.boolean(),
          }),
          'Installation state',
        ),
      },
    }),
    async (c) => c.json(await setupStatus(), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/claim',
      request: { body: body(credentials.extend({ code: z.string().max(512) })) },
      responses: { ...errors, 201: json(z.object({ id: z.string() }), 'Owner created') },
    }),
    async (c) => {
      // The installer's code has 256 bits; the limit still stops guessing a hand-picked one.
      await limitRequest(c.req.raw.headers, 'setup', 'claim', 10);
      const requested = c.req.header('accept-language')?.split(',')[0]?.split(';')[0];
      return c.json(
        await claim(
          c.req.valid('json'),
          isLocale(requested) ? requested : 'en',
        ),
        201,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/complete',
      request: { body: body(z.object({}).strict()) },
      responses: { ...errors, 200: json(ok, 'Wizard locked') },
    }),
    async (c) => c.json(await complete(c.req.raw.headers), 200),
  );

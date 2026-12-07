import { createRoute, z } from '@hono/zod-openapi';
import { router, json, errors } from '../../../platform/http/router';
import { personalExport, requestErasure } from './service';
export const exported = {
  ...errors,
  200: json(z.record(z.string(), z.unknown()), 'Personal data file'),
};
export const done = { ...errors, 200: json(z.object({ ok: z.literal(true) }), 'Completed') };
export const routes = router()
  .openapi(createRoute({ method: 'get', path: '/export', responses: exported }), async (c) => {
    c.header('Content-Disposition', 'attachment; filename="personal-data.json"');
    return c.json(await personalExport(c.req.raw.headers), 200);
  })
  .openapi(createRoute({ method: 'post', path: '/deletion', responses: done }), async (c) => {
    await requestErasure(c.req.raw.headers);
    return c.json({ ok: true as const }, 200);
  });

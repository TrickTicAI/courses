import { createRoute, z } from '@hono/zod-openapi';
import { db, type Transaction } from '../../../platform/db';
import { router, body, errors, json } from '../../../platform/http/router';
import { currentUser } from '../../accounts';
import { refreshPublicPages } from '../../courses';
export function mutation<P extends string, S extends z.ZodObject>(
  path: P,
  schema: S,
  write: (tx: Transaction, actor: string, input: z.output<S>) => Promise<void>,
  refresh = false,
) {
  const route = createRoute({
    method: 'post',
    path: '/',
    request: { body: body(schema as z.ZodObject) },
    responses: { 200: json(z.object({ ok: z.boolean() }), 'Saved'), ...errors },
  });
  return router().route(
    path,
    router().openapi(route, async (c) => {
      const actor = await currentUser(c.req.raw.headers);
      await db().transaction((tx) => write(tx, actor, c.req.valid('json') as z.output<S>));
      if (refresh) refreshPublicPages();
      return c.json({ ok: true }, 200);
    }),
  );
}

import { createRoute, z } from '@hono/zod-openapi';
import { getAuth } from '../../../platform/auth';
import { db } from '../../../platform/db';
import { readPublished, publicSections } from '../../courses';
import { releaseStatuses } from './service';
import { router, json, errors } from '../../../platform/http/router';
import { mutation } from '../../learning';
import { ruleInput, saveRule } from './service';
export const routes = router()
  .route(
    '/',
    mutation(
      '/save',
      z.object({ courseId: z.uuid(), rule: ruleInput }),
      async (tx, actor, input) => {
        await saveRule(tx, actor, input.courseId, input.rule);
      },
    ),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/outline',
      request: { params: z.object({ id: z.uuid() }) },
      responses: {
        200: json(
          z.array(z.object({ lessonId: z.uuid(), opensAt: z.iso.datetime().nullable() })),
          'Locked published lessons',
        ),
        ...errors,
      },
    }),
    async (c) => {
      const session = await (await getAuth()).api.getSession({ headers: c.req.raw.headers });
      const reader = db(),
        tree = await readPublished(c.req.valid('param').id);
      const states = await releaseStatuses(
        reader,
        tree,
        session?.user.banned ? undefined : session?.user.id,
      );
      const now = new Date();
      return c.json(
        publicSections(tree).flatMap((s) =>
          s.lessons.flatMap((l) => {
            const state = states.get(l.id);
            return state?.locked
              ? [
                  {
                    lessonId: l.id,
                    opensAt:
                      state.opensAt && state.opensAt > now ? state.opensAt.toISOString() : null,
                  },
                ]
              : [];
          }),
        ),
        200,
      );
    },
  );

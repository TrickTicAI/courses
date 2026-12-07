import { createRoute, z } from '@hono/zod-openapi';
import { revalidatePath } from 'next/cache';
import { body, errors, json, router } from '../../../platform/http/router';
import { document, language, slug, siteLinks } from '../model';
import { savePage, saveSiteLinks } from './service';
const invalidate = () => {
  try {
    revalidatePath('/[locale]', 'layout');
  } catch {
    /* Outside a Next.js request. */
  }
};
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'put',
      path: '/draft',
      request: {
        body: body(
          z.object({
            slug,
            locale: language,
            document,
            revision: z.int().nonnegative(),
            publish: z.boolean(),
          }),
        ),
      },
      responses: { ...errors, 200: json(z.object({ revision: z.int() }), 'Saved revision') },
    }),
    async (c) => {
      const input = c.req.valid('json');
      const result = await savePage(c.req.raw.headers, input);
      if (input.publish) invalidate();
      return c.json(result, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/links',
      request: {
        body: body(z.object({ locale: language, links: siteLinks, hidden: z.boolean() })),
      },
      responses: { ...errors, 200: json(z.object({ ok: z.literal(true) }), 'Site settings saved') },
    }),
    async (c) => {
      const { locale, links, hidden } = c.req.valid('json');
      const result = await saveSiteLinks(c.req.raw.headers, locale, links, hidden);
      invalidate();
      return c.json(result, 200);
    },
  );

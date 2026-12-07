import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { administrative, audit } from '../../accounts';
import { courseArchive, exportCourse, importCourse } from '../../courses';

import { csvInput, csvResult, importLearners } from './learners';
export const adminRoutes = router()
  .openapi(
    createRoute({
      method: 'post',
      path: '/learners',
      request: { body: body(csvInput) },
      responses: { ...errors, 200: json(csvResult, 'Import preview or receipt') },
    }),
    async (c) => c.json(await importLearners(c.req.raw.headers, c.req.valid('json')), 200),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/courses/{id}',
      request: { params: z.object({ id: z.uuid() }) },
      responses: { ...errors, 200: json(courseArchive, 'Portable course archive') },
    }),
    async (c) => {
      const archive = await exportCourse(c.req.valid('param').id);
      c.header('Content-Disposition', 'attachment; filename="' + archive.course.slug + '.json"');
      return c.json(archive, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/courses',
      request: {
        body: body(
          z.object({ archive: courseArchive, slug: courseArchive.shape.course.shape.slug }),
        ),
      },
      responses: { ...errors, 201: json(z.object({ id: z.uuid() }), 'Imported draft course') },
    }),
    async (c) => {
      const input = c.req.valid('json');
      const result = await administrative(c.req.raw.headers, false, async (tx, actor) => {
        const imported = await importCourse(tx, actor.id, input.archive, input.slug);
        await audit(tx, actor.id, 'import-export.course', imported.id);
        return imported;
      });
      return c.json(result, 201);
    },
  );

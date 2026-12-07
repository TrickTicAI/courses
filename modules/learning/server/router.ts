import { interfaceLanguage } from '../../../platform/i18n/schema';
import { router } from '../../../platform/http/router';
import { z } from '@hono/zod-openapi';
import { updateCourseCopy } from '../../courses';
import { requireTeacher } from './access';
import { mutation } from './mutation';
export const routes = router().route(
  '/',
  mutation(
    '/details',
    z.object({
      courseId: z.uuid(),
      revision: z.int().positive(),
      locale: interfaceLanguage,
      title: z.string().trim().min(1).max(200),
      description: z.string().max(8000),
    }),
    async (tx, actor, i) => {
      await requireTeacher(tx, actor, i.courseId);
      await updateCourseCopy(tx, i.courseId, i.revision, i.locale, i.title, i.description);
    },
    true,
  ),
);

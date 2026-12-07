import { HTTPException } from 'hono/http-exception';
import { getTranslations } from 'next-intl/server';
import { AdminFrame } from '../../../../platform/frame/admin';
import { db } from '../../../../platform/db';
import { readCurriculum } from '../../server/curriculum';
import { adminQuizzes } from '../../server/quizzes';
import { found, pageLocale, requireAdmin, staticMetadata } from '../lib/server';
import { CourseEditor } from './course-editor-client';

type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ tab?: string }> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'editor', '/admin/courses', false);
}

export default async function CourseEditorPage({ params, searchParams }: Props) {
  const { id } = await params;
  const locale = await pageLocale(params);
  const path = `/admin/courses/${id}`;
  const actor = await requireAdmin(locale, path);
  const tree = await found(async () => {
    if (!uuid.test(id)) throw new HTTPException(404, { message: 'not_found' });
    return readCurriculum(db(), id);
  });
  const quizzes = await adminQuizzes(id);
  const tab = (await searchParams).tab;
  const t = await getTranslations({ locale, namespace: 'courses.meta.editor' });
  return (
    <AdminFrame locale={locale} path={path} pageName={t('title')}>
      <CourseEditor
        locale={locale}
        owner={actor.role === 'owner'}
        initial={tree}
        quizzes={quizzes}
        tab={tab === 'quizzes' || tab === 'details' || tab === 'writing' ? tab : 'curriculum'}
      />
    </AdminFrame>
  );
}

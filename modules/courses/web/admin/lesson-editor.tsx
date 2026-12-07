import { HTTPException } from 'hono/http-exception';
import { schoolBrand } from '../../../../platform/frame';
import { db } from '../../../../platform/db';
import { readCurriculum } from '../../server/curriculum';
import { found, pageLocale, requireAdmin, staticMetadata } from '../lib/server';
import { LessonEditor } from './lesson-editor-client';

type Props = { params: Promise<{ locale: string; id: string; lessonId: string }> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'lessonEditor', '/admin/courses', false);
}

export default async function LessonEditorPage({ params }: Props) {
  const { id, lessonId } = await params;
  const locale = await pageLocale(params);
  await requireAdmin(locale, `/admin/courses/${id}/lessons/${lessonId}`);
  const tree = await found(async () => {
    if (!uuid.test(id) || !uuid.test(lessonId)) throw new HTTPException(404, { message: 'not_found' });
    const t = await readCurriculum(db(), id);
    if (!t.sections.some((s) => s.lessons.some((l) => l.id === lessonId))) throw new HTTPException(404, { message: 'not_found' });
    return t;
  });
  // The builder frame replaces the admin frame: the outline and the writing surface get the room.
  return <LessonEditor locale={locale} brand={await schoolBrand(locale)} initial={tree} lessonId={lessonId} />;
}

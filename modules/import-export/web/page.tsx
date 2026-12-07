import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { count, eq } from 'drizzle-orm';
import { PageBar, PageBody, PageColumns } from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { pageMetadata, requireViewer, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { db } from '../../../platform/db';
import { courses, lessons, mediaAssets, sections } from '../../../platform/db/schema';
import { recentImports } from '../server/history';
import { CourseShelf, ImportHistory, ImportLearners } from './tools';

export const generateMetadata = pageMetadata('import-export');
export default async function ImportPage({ params }: PageProps) {
  const locale = localeOf((await params).locale);
  const path = '/admin/import-export';
  if ((await requireViewer(locale, path)).role === 'learner') notFound();
  const t = await getTranslations({ locale, namespace: 'import-export' });
  const size = db()
    .select({ courseId: sections.courseId, n: count(lessons.id).as('n') })
    .from(sections)
    .leftJoin(lessons, eq(lessons.sectionId, sections.id))
    .groupBy(sections.courseId)
    .as('size');
  const history = recentImports();
  const catalogue = await db()
    .select({ id: courses.id, title: courses.title, slug: courses.slug, status: courses.status, cover: mediaAssets.url, lessons: size.n })
    .from(courses)
    .leftJoin(mediaAssets, eq(mediaAssets.id, courses.coverId))
    .leftJoin(size, eq(size.courseId, courses.id))
    .orderBy(courses.title);
  return (
    <AdminFrame locale={locale} path={path}>
      <PageBar title={t('title')} info={t('description')} />
      <PageBody>
        <PageColumns
          wide
          asideLabel={t('courses')}
          aside={
            <>
              <CourseShelf locale={locale} courses={catalogue.map((c) => ({ ...c, cover: c.cover ?? undefined, lessons: Number(c.lessons ?? 0) }))} />
              <ImportHistory locale={locale} items={await history} />
            </>
          }
        >
          <ImportLearners locale={locale} />
        </PageColumns>
      </PageBody>
    </AdminFrame>
  );
}

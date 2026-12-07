import { getTranslations } from 'next-intl/server';
import { listCourses } from '../../server/curriculum';
import { courseListFigures } from '../../server/owner-summary';
import { AdminFrame } from '../../../../platform/frame/admin';
import { pageLocale, requireAdmin, staticMetadata, school } from '../lib/server';
import { getSetting } from '../../../../platform/settings';
import { priceLabel } from '../lib/catalogue-items';
import { CourseManager } from './courses-client';

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'adminCourses', '/admin/courses', false);
}

export default async function AdminCoursesPage({ params }: Props) {
  const locale = await pageLocale(params);
  await requireAdmin(locale, '/admin/courses');
  const tc = await getTranslations({ locale, namespace: 'courses.course' });
  const [courses, { defaultLocale }, languages] = await Promise.all([
    listCourses(locale, true), school(), getSetting('settings.languages'),
  ]);
  const { coursePrice } = await import('../../../billing');
  const [figures, prices] = await Promise.all([
    courseListFigures(courses.map((c) => c.id)),
    Promise.all(courses.map((c) => coursePrice(c.id, true).catch(() => null))),
  ]);
  const rows = courses.map((c, i) => {
    const size = figures.size.get(c.id);
    return {
      ...c,
      chapters: size?.chapters ?? 0,
      lessons: size?.lessons ?? 0,
      learners: size?.learners ?? 0,
      newLearners: size?.newLearners ?? 0,
      price: priceLabel(locale, prices[i] ?? null, tc('freePrice')) ?? null,
    };
  });
  return (
    <AdminFrame locale={locale} path="/admin/courses">
      <CourseManager locale={locale} initial={rows} learners={figures.learners}
        newLearners={figures.newLearners} defaultLocale={defaultLocale} languages={languages} />
    </AdminFrame>
  );
}

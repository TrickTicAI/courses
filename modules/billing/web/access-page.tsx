import { getTranslations } from 'next-intl/server';
import type { Locale } from './format';
import { courseCovers, listCoursePrices, listManualGrants } from '../server/catalog';
import { AccessManager } from './access-client';

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'billing.access' });
  return { title: t('title'), description: t('meta') };
}

export default async function AccessPage({ locale }: { locale: Locale }) {
  const [courses, grants, covers] = await Promise.all([listCoursePrices(), listManualGrants(), courseCovers()]);
  return (
    <AccessManager
      locale={locale}
      courses={courses.items.map((c) => ({ id: c.courseId, title: c.title, cover: covers[c.courseId] ?? null }))}
      grants={grants}
    />
  );
}

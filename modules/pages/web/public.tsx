import { notFound } from 'next/navigation';
import { localeOf } from '../../../platform/i18n';
import { PublicFrame } from '../../../platform/frame/public';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { getTranslations } from 'next-intl/server';
import { CourseGrid, catalogueItems, type PriceSlot } from '../../courses';
import { pagePath } from '../model';
import { publishedPage, pageLanguagesForPath } from '../server/service';
import { PageSurface } from './surface';

export async function customMetadata(slug: string, locale: string) {
  const page = await publishedPage(slug, locale);
  if (!page) return null;
  const path = pagePath(slug),
    origin = bootstrap().APP_URL;
  const enabled = await getSetting('settings.languages');
  const variants = await pageLanguagesForPath(path, enabled);
  const url = (lang: string) => new URL('/' + lang + path, origin).href;
  return {
    title: page.searchTitle || page.title,
    description: page.description,
    alternates: {
      canonical: url(locale),
      languages: Object.fromEntries(variants.map((l) => [l, url(l)])),
    },
    openGraph: {
      title: page.searchTitle || page.title,
      description: page.description,
      url: url(locale),
    },
  };
}
export async function CustomPublicPage({
  slug,
  locale,
  price,
}: {
  slug: string;
  locale: ReturnType<typeof localeOf>;
  /** Each course card's price, from the selling module (the route passes it in). */
  price?: PriceSlot;
}) {
  const page = await publishedPage(slug, locale);
  if (!page) notFound();
  const showsCourses = page.sections.some((s) => s.kind === 'courses');
  const [items, t] = await Promise.all([
    showsCourses ? catalogueItems(locale, price) : Promise.resolve([]),
    getTranslations({ locale, namespace: 'courses.home' }),
  ]);
  return (
    <PublicFrame locale={locale} path={pagePath(slug)} availableLanguages={await pageLanguagesForPath(pagePath(slug), await getSetting('settings.languages'))}>
      <PageSurface
        browseLabel={t('browse')}
        page={page}
        home={slug === 'home'}
        locale={locale}
        courseCount={items.length}
        coursesSlot={showsCourses ? <CourseGrid locale={locale} items={items} open={t('viewCourse')} lead={false} /> : undefined}
      />
    </PublicFrame>
  );
}
type Props = { params: Promise<{ slug: string; locale: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug, locale } = await params;
  if (slug === 'home') notFound();
  return (await customMetadata(slug, localeOf(locale))) ?? notFound();
}
export default async function Page({ params, price }: Props & { price?: PriceSlot }) {
  const { slug, locale } = await params;
  if (slug === 'home') notFound();
  return <CustomPublicPage slug={slug} locale={localeOf(locale)} price={price} />;
}

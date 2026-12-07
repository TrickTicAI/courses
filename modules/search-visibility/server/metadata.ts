import type { MetadataRoute } from 'next';
import { eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { pagePath, publicPageList } from '../../pages';
import { publicReviews } from './reviews.gen';

export async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (await getSetting('search-visibility.hidden')) return [];
  const [locales, catalogue, pages] = await Promise.all([
    getSetting('settings.languages'),
    db()
      .select({ slug: courses.slug })
      .from(courses)
      .where(eq(courses.status, 'published'))
      .orderBy(courses.slug),
    publicPageList(),
  ]);
  const origin = bootstrap().APP_URL;
  const entries = (path: string, langs: string[]) => {
    const languages = Object.fromEntries(
      langs.map((l) => [l, new URL('/' + l + path, origin).href]),
    );
    return langs.map((l) => ({ url: languages[l], alternates: { languages } }));
  };
  const result = ['', '/courses', '/events', ...catalogue.map((c) => '/courses/' + c.slug)].flatMap(
    (p) => entries(p, locales),
  );
  for (const slug of new Set(pages.map((p) => p.slug))) {
    if (slug !== 'home')
      result.push(
        ...entries(
          pagePath(slug),
          locales.filter((l) => pages.some((p) => p.slug === slug && p.locale === l)),
        ),
      );
  }
  return result;
}
export async function robots(): Promise<MetadataRoute.Robots> {
  if (await getSetting('search-visibility.hidden'))
    return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/*/admin/', '/*/profile', '/*/dashboard', '/*/learn/'],
    },
    sitemap: new URL('/sitemap.xml', bootstrap().APP_URL).href,
  };
}
export async function courseSchema(
  course: { id: string; slug: string; title: string; description: string },
  locale: string,
) {
  const [school, reviews] = await Promise.all([getSetting('site.name'), publicReviews(course.id)]);
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.description,
    url: new URL('/' + locale + '/courses/' + course.slug, bootstrap().APP_URL).href,
    inLanguage: locale,
    provider: { '@type': 'Organization', name: school },
    ...(reviews.length
      ? {
          review: reviews.map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: r.name },
            reviewBody: r.body,
            reviewRating: { '@type': 'Rating', ratingValue: r.rating },
          })),
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: reviews.reduce((n, r) => n + r.rating, 0) / reviews.length,
            reviewCount: reviews.length,
          },
        }
      : {}),
  };
}

import { Suspense } from 'react';
import { PublicFrame } from '../../../../platform/frame/public';
import { pageLocale, staticMetadata } from '../lib/server';
import { catalogueItems, type PriceSlot } from '../lib/catalogue-items';
import { CatalogueFirstPage, CatalogueSearch } from './catalogue-client';

type Props = { params: Promise<{ locale: string }> };

export type { PriceSlot } from '../lib/catalogue-items';

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'catalogue', '/courses');
}

/** Every published course, searchable by title and description. The same for everyone, so cacheable. */
export default async function CataloguePage({ params, price }: Props & { price?: PriceSlot }) {
  const locale = await pageLocale(params);
  const items = await catalogueItems(locale, price);
  return (
    <PublicFrame locale={locale} path="/courses">
      <Suspense fallback={<CatalogueFirstPage locale={locale} items={items} />}>
          <CatalogueSearch locale={locale} items={items} />
        </Suspense>
        <noscript>
          <ul>{items.map((course) => <li key={course.id}><a href={`/${locale}/courses/${course.slug}`}>{course.title}</a></li>)}</ul>
        </noscript>
    </PublicFrame>
  );
}

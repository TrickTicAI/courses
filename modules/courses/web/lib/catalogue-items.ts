import { getTranslations } from 'next-intl/server';
import { publicRatings } from '../../../reviews';
import { listCourses } from '../../server/curriculum';
import type { Locale } from '../../server/content';
import { publishedCounts } from './data';

/** The selling card's boundary: a course's price, if it has one (the route passes it in). */
export type PriceSlot = (courseId: string) => Promise<{ amountMinor: number; currency: string } | null>;

/** One course as the public cards show it. */
export interface CourseCardItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverId: string | null;
  meta?: string;
  price?: string;
  rating?: string;
}

/** A price as a card shows it: "Free", or the amount in its own currency. */
export function priceLabel(locale: string, price: { amountMinor: number; currency: string } | null, free: string) {
  if (!price) return undefined;
  if (!price.amountMinor) return free;
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: price.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: price.currency,
    minimumFractionDigits: price.amountMinor % 10 ** digits === 0 ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(price.amountMinor / 10 ** digits);
}

/** Every published course with its chapter and lesson counts, rating and price, in catalogue order. */
export async function catalogueItems(locale: Locale, price?: PriceSlot): Promise<CourseCardItem[]> {
  const list = await listCourses(locale, false);
  const [tc, teaching, sizes, prices, ratings] = await Promise.all([
    getTranslations({ locale, namespace: 'courses.course' }),
    getTranslations({ locale, namespace: 'learning' }),
    publishedCounts(list.map((c) => c.id)),
    Promise.all(list.map((c) => (price ? price(c.id).catch(() => null) : Promise.resolve(null)))),
    publicRatings(),
  ]);
  return list.map(({ id, slug, title, description, coverId }, i) => {
    const n = sizes.get(id) ?? { sections: 0, lessons: 0 };
    const average = ratings.get(id);
    const rating =
      average === undefined ? undefined : teaching('stars', { rating: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(average) });
    return { id, slug, title, description, coverId, rating, meta: tc('syllabusMeta', n), price: priceLabel(locale, prices[i] ?? null, tc('freePrice')) };
  });
}

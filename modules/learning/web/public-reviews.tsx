import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { getTranslations } from 'next-intl/server';
import { Section } from '@platform/ui';
import { reviewList } from '../../reviews';
export async function PublicReviews({
  courseId,
  locale,
}: {
  courseId: string;
  locale: InterfaceLocale;
}) {
  const rows = await reviewList(courseId);
  if (!rows.length) return null;
  const t = await getTranslations({ locale, namespace: 'learning' });
  const average = rows.reduce((s, r) => s + r.rating, 0) / rows.length;
  return (
    <Section
      title={t('reviews')}
      description={t('stars', {
        rating: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(average),
      })}
    >
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.userId}>
            <strong>{r.name}</strong> · {t('stars', { rating: r.rating })}
            {r.body ? <p className="whitespace-pre-wrap break-words">{r.body}</p> : null}
          </li>
        ))}
      </ul>
    </Section>
  );
}

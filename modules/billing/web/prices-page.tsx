import { getTranslations } from 'next-intl/server';
import { Alert, LinkButton, PageBar, PageBody } from '@platform/ui';
import { count, type Locale } from './format';
import { courseCovers, listCoursePrices } from '../server/catalog';
import { PriceList } from './prices-client';

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'billing.prices' });
  return { title: t('title'), description: t('meta') };
}

export default async function PricesPage({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'billing.prices' });
  const [prices, covers] = await Promise.all([listCoursePrices(), courseCovers()]);
  const published = prices.items.filter((course) => course.status === 'published');
  const paid = published.filter((course) => course.amountMinor > 0).length;
  const free = published.length - paid;
  const hidden = prices.items.length - published.length;
  return (
    <>
      <PageBar
        title={t('title')}
        info={t('meta')}
        meta={
          prices.items.length
            ? t('summary', { paid: count(locale, paid), free: count(locale, free), hidden: count(locale, hidden) })
            : undefined
        }
        actions={
          <LinkButton variant="secondary" href={'/' + locale + '/admin/offers'}>
            {t('plans')}
          </LinkButton>
        }
      />
      <PageBody>
        {!prices.paymentsConnected && paid ? (
          <Alert
            tone="warning"
            title={t('notConnectedTitle')}
            className="w-fit max-w-full"
            action={
              <LinkButton variant="secondary" size="sm" href={'/' + locale + '/admin/payments'}>
                {t('connect')}
              </LinkButton>
            }
          >
            {t('notConnectedText')}
          </Alert>
        ) : null}
        <PriceList
          locale={locale}
          items={prices.items.map((course) => ({ ...course, cover: covers[course.courseId] ?? null }))}
          paymentsConnected={prices.paymentsConnected}
          defaultCurrency={prices.defaultCurrency}
        />
      </PageBody>
    </>
  );
}

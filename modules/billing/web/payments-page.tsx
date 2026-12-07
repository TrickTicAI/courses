import { getTranslations } from 'next-intl/server';
import { InfoTip, PageBar, PageBody } from '@platform/ui';
import type { Locale } from './format';
import { connection } from '../server/admin-service';
import { webhookEvents } from '../server/provider';
import { SellingSettings } from './selling-settings';
import { getSetting } from '../../../platform/settings';
import { viewer } from '../../../platform/frame';
import { PaymentProviders } from './payments-client';
import { providerOrder } from './provider-order';
import { listCoursePrices } from '../server/catalog';

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'billing.payments' });
  return { title: t('title'), description: t('meta') };
}

export default async function PaymentsPage({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'billing.payments' });
  const s = await getTranslations({ locale, namespace: 'billing.selling' });
  const [state, who, grow, currency, schoolLocale, selling, catalog] = await Promise.all([
    connection(),
    viewer(),
    getSetting('billing.grow'),
    getSetting('site.currency'),
    getSetting('site.locale'),
    getSetting('billing.selling'),
    listCoursePrices(),
  ]);
  // The invoice preview's line: a course the school sells, or a plain word when it sells none yet.
  const sample =
    catalog.items.find((c) => c.status === 'published' && c.amountMinor > 0)?.title ?? s('previewSample');
  const owner = who?.role === 'owner';
  const providers = (
    <section aria-labelledby="providers" className="flex flex-col gap-3">
      <span className="flex items-center gap-1">
        <h2 id="providers" className="text-md font-semibold text-fg">
          {t('providers')}
        </h2>
        <InfoTip about={t('providers')}>{t('providersInfo')}</InfoTip>
      </span>
      <PaymentProviders
        order={providerOrder({ currency, locale: schoolLocale })}
        stripe={state}
        grow={{ connected: !!grow, sandbox: grow?.sandbox ?? null }}
        owner={owner}
        events={[...webhookEvents]}
      />
    </section>
  );
  return (
    <>
      <PageBar title={t('title')} info={t('meta')} />
      <PageBody>
        {owner ? (
          <SellingSettings settings={selling} currency={currency} sample={sample} providers={providers} />
        ) : (
          providers
        )}
      </PageBody>
    </>
  );
}

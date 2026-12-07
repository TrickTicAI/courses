import { getTranslations } from 'next-intl/server';
import { BookOpen } from 'lucide-react';
import { Badge, Card, Container, EmptyState, LinkButton, PageHeader, PageBar, PageBody, Panel, art } from '@platform/ui';
import { listOffers } from '../server/offers';
import { listCoursePrices } from '../server/catalog';
import { getSetting } from '../../../platform/settings';
import { quoteTax } from '../server/tax';
import { guestPolicy } from '../server/peers';
import { PurchaseBox } from './purchase-box';
import { OfferEditor } from './offer-editor';
import { money, type Locale } from './format';

export async function offersMetadata(locale: Locale, admin: boolean) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' });
  return { title: t(admin ? 'admin' : 'title') };
}
export async function OffersScreen({ locale, admin }: { locale: Locale; admin: boolean }) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' });
  const [offers, catalog, keys, smtp, policy, config, grow] = await Promise.all([
    listOffers(admin),
    admin ? listCoursePrices() : null,
    getSetting('payments.stripe'),
    getSetting('email.smtp'),
    guestPolicy(),
    getSetting('billing.selling'),
    getSetting('billing.grow'),
  ]);
  let hasPrimaryOffer = false;
  const priced = offers.map((o) => {
    const quote = quoteTax(o.amountMinor, config);
    const providers = [
      ...(keys ? ['stripe' as const] : []),
      ...(grow && o.currency === 'ILS' && o.kind === 'bundle' ? ['grow' as const] : []),
    ];
    const price = money(locale, quote.totalMinor, o.currency);
    const terms =
      o.kind === 'membership'
        ? t(o.interval === 'year' ? 'priceYear' : 'priceMonth', { price })
        : o.kind === 'instalment'
          ? t('priceParts', { count: o.instalments!, price })
          : price;
    const primary = !hasPrimaryOffer && (quote.totalMinor === 0 || providers.length > 0);
    if (primary) hasPrimaryOffer = true;
    const offer = {
      actionVariant: primary ? 'primary' as const : 'secondary' as const,
      terms,
      providerModes: { grow: grow?.sandbox },
      courseId: o.courses[0].id,
      offerId: o.id,
      recoveryEnabled: config.recoveryEnabled,
      title: o.title,
      amountMinor: quote.totalMinor,
      originalMinor: quote.totalMinor,
      netMinor: quote.netMinor,
      taxMinor: quote.taxMinor,
      automaticTax: config.taxMode === 'stripe',
      discountMinor: 0,
      currency: o.currency,
      available: providers.length > 0,
      providers,
      guestCheckout: o.kind === 'bundle' && !!smtp && policy === 'allowed',
      testMode: keys ? keys.secretKey.includes('_test_') : (grow?.sandbox ?? null),
    };
    return { o, terms, unavailable: !offer.available && offer.originalMinor > 0, purchase: <PurchaseBox locale={locale} offer={offer} /> };
  });
  const hasOffers = offers.length > 0;
  const cards = hasOffers ? (
    <div className="grid gap-4 md:grid-cols-2">
      {priced.map(({ o, terms }) => (
        <Panel key={o.id} title={o.title} art={o.kind === 'bundle' ? art.book : art.payments}>
          <p className="text-fg-2">
            {t(o.kind)}
            {' · ' + terms}
          </p>
          {o.allCourses ? (
            <p>{t('all')}</p>
          ) : (
            <ul className="list-disc ps-5">
              {o.courses.map((c) => (
                <li key={c.id}>{c.title}</li>
              ))}
            </ul>
          )}
        </Panel>
      ))}
    </div>
  ) : (
    <EmptyState art={art.payments} title={t('empty')} />
  );
  if (admin && catalog)
    return (
      <>
        <PageBar
          title={t('admin')}
          actions={
            <OfferEditor
              courses={catalog.items.filter((c) => c.status === 'published')}
              currency={catalog.defaultCurrency}
            />
          }
        />
        <PageBody>{cards}</PageBody>
      </>
    );
  return (
    <Container className="flex flex-col gap-5 py-6 sm:py-8">
      <PageHeader icon={<img src={art.payments} alt="" className="size-7 object-contain" />} title={t('title')} meta={t('lead')} />
      {hasOffers ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* Cards in a row share one height, so their prices and buy buttons line up. */}
          {priced.map(({ o, purchase, terms, unavailable }) => (
            <li key={o.id} className="min-w-0">
              <Card role="region" aria-labelledby={`offer-${o.id}`} className="h-full overflow-hidden">
                <div className="flex items-center gap-3 p-5">
                  <img
                    src={o.kind === 'bundle' ? art.book : art.payments}
                    alt=""
                    className="size-12 shrink-0 rounded-md bg-brand-wash object-contain p-1"
                  />
                  <div className="min-w-0">
                    <Badge tone="neutral">{t(o.kind)}</Badge>
                    <h2 id={`offer-${o.id}`} dir="auto" className="mt-1 break-words text-md font-semibold text-fg">
                      {o.title}
                    </h2>
                  </div>
                </div>
                <div className="mx-5 flex-1 border-t border-line py-4">
                  <p className="mb-2 text-xs font-medium text-fg-3">{t('courses')}</p>
                  <ul className="flex flex-col gap-2">
                    {(o.allCourses ? [{ id: 'all', title: t('all') }] : o.courses).map((course) => (
                      <li key={course.id} className="flex items-start gap-2 text-sm text-fg-2">
                        <BookOpen aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-3" />
                        <span dir="auto" className="min-w-0 break-words">{course.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="border-t border-line bg-surface-2 p-5">
                  {unavailable && (
                    <p className="num mb-3 text-lg font-semibold text-fg">{terms}</p>
                  )}
                  {purchase}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="w-full">
          <EmptyState
            art={art.payments}
            title={t('empty')}
            headingLevel={2}
            description={t('emptyText')}
            action={<LinkButton variant="primary" href={`/${locale}/courses`}>{t('browse')}</LinkButton>}
          />
        </Card>
      )}
    </Container>
  );
}

import { getTranslations } from 'next-intl/server';
import { CalendarSync, ExternalLink, Layers, Library, Plus, SplitSquareHorizontal } from 'lucide-react';
import { Badge, Cover, EmptyState, InfoTip, LinkButton, PageBar, PageBody, Panel, art } from '@platform/ui';
import { listOffers, offerSales } from '../server/offers';
import { courseCovers, listCoursePrices } from '../server/catalog';
import { getSetting } from '../../../platform/settings';
import { quoteTax } from '../server/tax';
import { OfferEditor } from './offer-editor';
import { count, money, type Locale } from './format';

const kinds = ['bundle', 'membership', 'instalment'] as const;
const icons = { bundle: Layers, membership: CalendarSync, instalment: SplitSquareHorizontal };
// A bundle's covers lie fanned like cards in a hand: the middle one on top and straight.
const fan: Record<number, string[]> = { 2: ['-rotate-3', 'rotate-3'], 3: ['-rotate-6', 'z-10', 'rotate-6'] };

/**
 * The owner's selling plans: each plan as a card led by its courses' own covers, and a last card
 * that starts a new plan of each kind, so the grid's row stays full and the kinds explain themselves.
 */
export async function AdminOffersScreen({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' });
  const o = await getTranslations({ locale, namespace: 'billing.offersAdmin' });
  const [offers, catalog, config, sales, covers] = await Promise.all([
    listOffers(true),
    listCoursePrices(),
    getSetting('billing.selling'),
    offerSales(),
    courseCovers(),
  ]);
  const published = catalog.items.filter((c) => c.status === 'published');
  const editor = <OfferEditor courses={published} currency={catalog.defaultCurrency} />;
  const terms = (offer: (typeof offers)[number]) => {
    const price = money(locale, quoteTax(offer.amountMinor, config).totalMinor, offer.currency);
    return offer.kind === 'membership'
      ? t(offer.interval === 'year' ? 'priceYear' : 'priceMonth', { price })
      : offer.kind === 'instalment'
        ? t('priceParts', { count: offer.instalments!, price })
        : price;
  };
  // The last card of the grid: one row per kind of plan, each opening the new plan window on that kind.
  const starter = (
    <section
      aria-labelledby="plan-kinds"
      className="flex h-full flex-col gap-4 rounded-lg border border-dashed border-line-strong p-5"
    >
      <span className="flex items-center gap-1">
        <h2 id="plan-kinds" className="text-md font-semibold text-fg">
          {o('kindsTitle')}
        </h2>
        <InfoTip about={o('kindsTitle')}>{o('kindsInfo')}</InfoTip>
      </span>
      <ul className="flex flex-1 flex-col gap-2">
        {kinds.map((kind) => {
          const Icon = icons[kind];
          const ofKind = offers.filter((offer) => offer.kind === kind);
          const n = ofKind.length;
          // The school's own plan of this kind says what the kind is; an example stands in until there is one.
          const first = ofKind[0];
          return (
            <li key={kind} className="flex flex-1 flex-col">
              <OfferEditor
                courses={published}
                currency={catalog.defaultCurrency}
                start={kind}
                trigger={
                  <button
                    type="button"
                    className="group/kind flex w-full flex-1 items-center gap-3 rounded-md bg-surface px-3.5 py-3 text-start shadow-control outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
                  />
                }
              >
                {/* The name starts with what the button does and holds the text it shows (label in name). */}
                <span className="sr-only">{o('newPlanLead')} </span>
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-5">
                  <Icon />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-base font-medium text-fg">
                    {t(kind)}
                    {n ? (
                      <span className="num rounded-full bg-surface-2 px-2 text-xs font-medium text-fg-2">{count(locale, n)}</span>
                    ) : null}
                  </span>
                  <span className="text-sm text-fg-2">{o(kind + 'Line')}</span>
                  {first ? (
                    // The plan's name, then its price kept whole: when both don't fit, the price takes the next line.
                    <span className="flex flex-wrap items-baseline gap-x-2 text-sm text-fg-3">
                      <bdi className="min-w-0 break-words">{first.title}</bdi>
                      <span className="num font-medium whitespace-nowrap text-fg-2">{terms(first)}</span>
                    </span>
                  ) : (
                    <span className="text-sm break-words text-fg-3">{o(kind + 'Example')}</span>
                  )}
                </span>
                <Plus aria-hidden className="size-4 shrink-0 text-fg-3 group-hover/kind:text-fg" />
              </OfferEditor>
            </li>
          );
        })}
      </ul>
    </section>
  );
  return (
    <>
      <PageBar
        title={t('admin')}
        info={o('meta')}
        actions={
          <>
            <LinkButton variant="secondary" href={'/' + locale + '/offers'} target="_blank">
              <ExternalLink aria-hidden />
              {o('viewPage')}
            </LinkButton>
            {offers.length ? editor : null}
          </>
        }
      />
      <PageBody>
        {offers.length ? (
          <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {offers.map((offer) => {
              const Icon = icons[offer.kind as keyof typeof icons] ?? Layers;
              const sold = sales.filter((row) => row.offerId === offer.id);
              const soldCount = sold.reduce((sum, row) => sum + row.sold, 0);
              const strip = offer.courses.slice(0, 3);
              return (
                <li key={offer.id} className="min-w-0">
                  <section
                    aria-labelledby={'offer-' + offer.id}
                    className="flex h-full flex-col overflow-clip rounded-lg bg-surface shadow-card"
                  >
                    {/* Each kind leads with its own picture of what it sells: a membership opens the whole
                        catalog (its size, not covers), a bundle fans out its courses' covers, and a plan
                        for one course shows that course's cover. */}
                    {offer.allCourses ? (
                      <div aria-hidden className="flex h-32 items-center justify-center gap-4 bg-brand-wash px-5 max-sm:h-24">
                        <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-surface text-fg shadow-card [&_svg]:size-7 max-sm:size-11 max-sm:[&_svg]:size-5.5">
                          <Library />
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="num text-metric leading-none font-semibold tracking-tight text-fg">{count(locale, offer.courses.length)}</span>
                          <span className="text-sm text-fg-2">{o('catalogCourses', { count: offer.courses.length })}</span>
                        </span>
                      </div>
                    ) : strip.length > 1 ? (
                      <div aria-hidden className="flex h-32 items-center justify-center bg-surface-2 px-5 max-sm:h-24">
                        {strip.map((course, i) => (
                          <Cover
                            key={course.id}
                            src={covers[course.id] ?? undefined}
                            title={course.title}
                            className={
                              'aspect-auto h-20 w-28 max-h-none shrink-0 rounded-md shadow-card ring-2 ring-surface max-sm:h-16 max-sm:w-24 ' +
                              (i ? '-ms-8 ' : '') +
                              fan[strip.length]![i]
                            }
                          />
                        ))}
                        {offer.courses.length > strip.length ? (
                          <span className="num -ms-3 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-fg shadow-card">
                            <bdi dir="ltr">+{count(locale, offer.courses.length - strip.length)}</bdi>
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <div aria-hidden className="h-32 max-sm:h-24">
                        {strip[0] ? (
                          <Cover src={covers[strip[0].id] ?? undefined} title={strip[0].title} className="h-full max-h-none" />
                        ) : (
                          <Cover art={art.book} className="h-full max-h-none" />
                        )}
                      </div>
                    )}
                    <div className="flex flex-1 flex-col gap-4 p-5">
                      <div className="flex flex-col gap-1.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge tone="neutral">
                            <Icon aria-hidden />
                            {t(offer.kind)}
                          </Badge>
                          {offer.published ? null : <Badge tone="outline">{o('hidden')}</Badge>}
                        </span>
                        <h2 id={'offer-' + offer.id} className="text-md font-semibold break-words text-fg">
                          <bdi>{offer.title}</bdi>
                        </h2>
                        <span className="num text-xl font-semibold tracking-tight whitespace-nowrap text-fg">{terms(offer)}</span>
                      </div>
                      <div className="flex flex-col gap-2 border-t border-line pt-4">
                        <span className="text-xs font-medium text-fg-3">
                          {offer.allCourses ? t('all') : o('inside', { count: offer.courses.length })}
                        </span>
                        <ul className="flex flex-col gap-1.5">
                          {offer.courses.slice(0, 4).map((course) => (
                            <li key={course.id} className="text-sm break-words text-fg">
                              <bdi>{course.title}</bdi>
                            </li>
                          ))}
                          {offer.courses.length > 4 ? (
                            <li className="text-sm text-fg-3">{o('more', { count: offer.courses.length - 4 })}</li>
                          ) : null}
                        </ul>
                      </div>
                      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-sm text-fg-3">
                        <span>{soldCount ? o('sold', { count: soldCount }) : o('notSold')}</span>
                        {sold.map((row) => (
                          <span key={row.currency} className="num font-medium text-fg">
                            {money(locale, row.totalMinor, row.currency)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </section>
                </li>
              );
            })}
            <li className="min-w-0">{starter}</li>
          </ul>
        ) : (
          <Panel>
            <EmptyState art={art.sprout} title={t('empty')} description={o('emptyText')} action={editor} />
          </Panel>
        )}
      </PageBody>
    </>
  );
}

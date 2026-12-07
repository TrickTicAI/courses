import { getTranslations } from 'next-intl/server';
import { Download } from 'lucide-react';
import { EmptyState, LinkButton, PageBar, PageBody, Panel, SummaryBar, art } from '@platform/ui';
import { getSetting } from '../../../platform/settings';
import { CommerceError } from '../index';
import { filterSchema, listOrders, orderSummary, orderViewSchema, type OrderView } from '../server/service';
import { courseChoices } from '../server/courses';
import { count, isDay, money, wholeMoney, zonedDayStart, type Locale } from './format';
import { OrderSearch, OrderTable } from './orders-client';

const PAGE = 25;
type Search = Record<string, string | string[] | undefined>;

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'orders' });
  return { title: t('title'), description: t('meta') };
}

/**
 * The filters as the page's own query (days in the viewer's time zone) and as the API's
 * query (instants). An invalid field is dropped on its own; the rest still apply.
 */
function filters(search: Search) {
  const one = (key: string) => {
    const value = search[key];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  };
  const valid = <K extends keyof typeof filterSchema.shape>(key: K, value: unknown) =>
    filterSchema.shape[key].safeParse(value).success ? (value as string) : undefined;
  const tz = one('tz');
  const from = isDay(one('from')) ? one('from') : undefined;
  const to = isDay(one('to')) ? one('to') : undefined;
  const form = {
    email: valid('email', one('email')),
    status: orderViewSchema.safeParse(one('status')).data,
    courseId: valid('courseId', one('courseId')),
    coupon: valid('coupon', one('coupon')),
    from,
    to,
    tz: tz && tz.length <= 64 ? tz : undefined,
  };
  const api = {
    email: form.email,
    status: form.status,
    courseId: form.courseId,
    coupon: form.coupon,
    from: from ? zonedDayStart(from, form.tz) : undefined,
    to: to ? zonedDayStart(to, form.tz, 1) : undefined,
  };
  const offset = Math.max(0, Math.floor(Number(one('offset') ?? 0)) || 0);
  return { form, api, offset };
}

export default async function OrdersScreen({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<Search>;
}) {
  const t = await getTranslations({ locale, namespace: 'orders' });
  const s = await getTranslations({ locale, namespace: 'billing.status' });
  const { form, api, offset } = filters(await searchParams);
  const [page, courses, summary, siteCurrency] = await Promise.all([
    listOrders(api, PAGE, offset).catch((error) => {
      // A range that ends before it starts matches nothing; anything else is a real failure.
      if (error instanceof CommerceError && error.code === 'invalid_period')
        return { items: [], hasMore: false };
      throw error;
    }),
    courseChoices(),
    orderSummary(),
    getSetting('site.currency'),
  ]);
  const href = (extra: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...form, ...extra }))
      if (value !== undefined && value !== '' && String(value) !== '0') params.set(key, String(value));
    const text = params.toString();
    return '/' + locale + '/admin/orders' + (text ? '?' + text : '');
  };
  const exportParams = new URLSearchParams(
    Object.entries(api).filter((entry): entry is [string, string] => !!entry[1]),
  ).toString();
  const filtered = [form.email, form.status, form.courseId, form.coupon, form.from, form.to].some(Boolean);
  // The school's own currency leads; another currency with more sales takes its place.
  const revenue =
    summary.revenue.find((row) => row.currency === siteCurrency && (row.current || row.previous)) ??
    summary.revenue[0];
  const change =
    revenue && revenue.previous > 0 ? Math.round(((revenue.current - revenue.previous) / revenue.previous) * 100) : null;
  const refunded = revenue?.refunded ?? 0;
  const tones = { paid: 'success', free: 'info', pending: 'info', refunded: 'warning', disputed: 'danger', cancelled: 'neutral' } as const;
  // The states read as the rows' badges do: a free enrolment is not a paid order.
  const viewLabel = (view: OrderView) => (view === 'free' ? t('freeEnrolment') : s(view));
  const viewTitle = form.status === 'free' ? t('viewFree') : form.status ? t('viewTitle', { status: s(form.status) }) : t('allOrders');
  const trend =
    change === null ? null : (
      <span
        className={
          'num inline-flex items-center rounded-full px-1.5 text-xs font-medium ' +
          (change > 0 ? 'bg-success-soft text-success' : change < 0 ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-fg-2')
        }
      >
        <bdi dir="ltr">{(change > 0 ? '+' : '') + change + '%'}</bdi>
      </span>
    );
  return (
    <>
      <PageBar
        title={t('title')}
        info={t('meta')}
        actions={
          <LinkButton
            variant="secondary"
            href={'/api/admin/orders/export' + (exportParams ? '?' + exportParams : '')}
            download="orders.csv"
          >
            <Download aria-hidden />
            {t('export')}
          </LinkButton>
        }
      />
      <PageBody>
        {/* One card sums the list up: the money of the last 30 days beside how the orders split by state. */}
        <section
          aria-label={t('summaryTitle')}
          className="grid gap-x-8 gap-y-5 rounded-lg bg-surface p-5 shadow-card md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:items-center"
        >
          <div className="flex items-center gap-4 md:border-e md:border-line md:pe-8">
            <img src={art.payments} alt="" aria-hidden className="size-14 shrink-0 object-contain" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm text-fg-3">{t('revenueLabel')}</span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="num text-metric font-semibold tracking-tight text-fg">
                  {wholeMoney(locale, revenue?.current ?? 0, revenue?.currency ?? siteCurrency)}
                </span>
                {trend}
              </span>
              <span className="text-sm text-fg-3">
                {refunded
                  ? t('statRefundedDetail', { amount: money(locale, refunded, revenue!.currency) })
                  : t('statRefundedNone')}
              </span>
            </div>
          </div>
          <SummaryBar
            label={t('views')}
            all={{
              label: t('viewAll'),
              display: count(locale, summary.total),
              href: href({ status: undefined, offset: undefined }),
              current: !form.status,
            }}
            segments={(['paid', 'free', 'pending', 'refunded', 'disputed', 'cancelled'] as const).map((status) => ({
              key: status,
              label: viewLabel(status),
              count: summary.counts[status],
              display: count(locale, summary.counts[status]),
              href: href({ status, offset: undefined }),
              tone: tones[status],
              current: form.status === status,
            }))}
          />
        </section>
        <Panel
          flush
          aria-labelledby="orders-list"
          toolbar={
            <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-3 pt-4">
              <h2 id="orders-list" className="flex items-center gap-2 text-md font-semibold text-fg">
                {viewTitle}
                <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-2">
                  {count(locale, form.status ? summary.counts[form.status] : summary.total)}
                </span>
              </h2>
              <OrderSearch locale={locale} values={form} courses={courses} />
            </div>
          }
          footer={
            offset > 0 || page.hasMore ? (
              <nav aria-label={t('pages')} className="flex w-full justify-between gap-3">
                {offset > 0 ? (
                  <LinkButton variant="secondary" size="sm" href={href({ offset: Math.max(0, offset - PAGE) })}>
                    {t('newer')}
                  </LinkButton>
                ) : (
                  <span />
                )}
                {page.hasMore ? (
                  <LinkButton variant="secondary" size="sm" href={href({ offset: offset + PAGE })}>
                    {t('older')}
                  </LinkButton>
                ) : null}
              </nav>
            ) : undefined
          }
        >
          {page.items.length ? (
            <OrderTable locale={locale} orders={page.items} />
          ) : (
            <EmptyState
              art={filtered ? art.search : art.sprout}
              title={filtered ? t('emptyFiltered') : t('empty')}
              description={filtered ? t('emptyFilteredText') : t('emptyText')}
              action={
                filtered ? (
                  <LinkButton variant="secondary" href={'/' + locale + '/admin/orders'}>
                    {t('clear')}
                  </LinkButton>
                ) : (
                  <LinkButton variant="secondary" href={'/' + locale + '/admin/prices'}>
                    {t('setPrices')}
                  </LinkButton>
                )
              }
            />
          )}
        </Panel>
      </PageBody>
    </>
  );
}

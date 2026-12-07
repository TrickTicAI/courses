import { getTranslations } from 'next-intl/server';
import { PageBar, PageBody, SummaryBar } from '@platform/ui';
import { count, type Locale } from './format';
import { getSetting } from '../../../platform/settings';
import { countCoupons, couponSummary, courseChoices, listCoupons, type CouponView } from '../server/service';
import { CouponList, CouponSearch, NewCoupon } from './coupons-client';

const PAGE = 50;
const views = ['active', 'scheduled', 'ended'] as const;
const dots = { success: 'bg-success', info: 'bg-info', neutral: 'bg-line-strong' };

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'coupons' });
  return { title: t('title'), description: t('meta') };
}

export default async function CouponsPage({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const requested = Number(search.page);
  const page = Number.isInteger(requested) && requested > 1 ? requested : 1;
  const view = views.find((v) => v === search.view) as CouponView | undefined;
  const query = typeof search.q === 'string' && search.q.trim() ? search.q.trim().slice(0, 40) : undefined;
  const t = await getTranslations({ locale, namespace: 'coupons' });
  const [coupons, total, summary, courses, currency] = await Promise.all([
    listCoupons(PAGE, (page - 1) * PAGE, view, query),
    countCoupons(view, query),
    couponSummary(),
    courseChoices(),
    getSetting('site.currency'),
  ]);
  const base = '/' + locale + '/admin/coupons';
  const href = (next: { view?: string; q?: string; page?: number }) => {
    const params = new URLSearchParams();
    if (next.view) params.set('view', next.view);
    if (next.q) params.set('q', next.q);
    if (next.page && next.page > 1) params.set('page', String(next.page));
    const text = params.toString();
    return base + (text ? '?' + text : '');
  };
  const all = summary.active + summary.scheduled + summary.ended;
  const segments = views.map((v) => ({
    key: v,
    label: t(v === 'ended' ? 'viewEnded' : v),
    count: summary[v],
    display: count(locale, summary[v]),
    href: href({ view: v, q: query }),
    tone: (v === 'active' ? 'success' : v === 'scheduled' ? 'info' : 'neutral') as 'success' | 'info' | 'neutral',
    current: view === v,
  }));
  const newCoupon = <NewCoupon courses={courses} defaultCurrency={currency} />;
  return (
    <>
      <PageBar
        title={t('title')}
        info={t('meta')}
        meta={
          all
            ? t('summaryLine', { active: summary.active, uses: summary.uses, ending: summary.endingSoon })
            : undefined
        }
        actions={all ? newCoupon : undefined}
      />
      <PageBody>
        {all ? (
          <div className="flex flex-wrap items-center gap-3">
            <SummaryBar
              bar={false}
              label={t('views')}
              className="max-sm:hidden"
              all={{ label: t('viewAll'), display: count(locale, all), href: href({ q: query }), current: !view }}
              segments={segments}
            />
            <CouponSearch
              action={base}
              view={view}
              value={query}
              views={[
                { key: 'all', label: t('viewAll'), display: count(locale, all), href: href({ q: query }), current: !view, tone: '' },
                ...segments.map((segment) => ({
                  key: segment.key,
                  label: segment.label,
                  display: segment.display,
                  href: segment.href,
                  current: segment.current,
                  tone: dots[segment.tone],
                })),
              ]}
            />
          </div>
        ) : null}
        <CouponList
          locale={locale}
          coupons={coupons}
          courses={courses}
          now={Date.now()}
          page={page}
          pages={Math.ceil(total / PAGE)}
          pageHref={href({ view, q: query })}
          filtered={!!(view || query)}
          clearHref={base}
          create={newCoupon}
        />
      </PageBody>
    </>
  );
}

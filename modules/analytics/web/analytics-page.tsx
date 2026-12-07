import { z } from 'zod';
import { listGroups } from '../../groups';
import { getTranslations } from 'next-intl/server';
import { ChartColumn, CircleCheck, GraduationCap, Lightbulb, ListOrdered, TrendingDown, TriangleAlert } from 'lucide-react';
import {
  Alert,
  EmptyState,
  LinkButton,
  PageBar,
  PageBody,
  Panel,
  StatRow,
  StatTile,
  art,
} from '@platform/ui';
import { analytics } from '../server/service';
import { getSetting } from '../../../platform/settings';
import { courseChoices, salesByItem } from '../server/courses';
import { count, isDay, money, percent, utcDay, wholeMoney, type Locale } from './format';
import { AnalyticsFilters, Bars, PeriodTabs, RevenueChart } from './analytics-client';

type Search = Record<string, string | string[] | undefined>;
const DAY = 86400000;

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'analytics' });
  return { title: t('title') };
}

function period(search: Search) {
  const one = (key: string) => (typeof search[key] === 'string' ? (search[key] as string) : undefined);
  const days = [7, 30, 90].includes(Number(one('days'))) ? Number(one('days')) : 30;
  const fromDay = isDay(one('from')) ? one('from') : undefined;
  const toDay = isDay(one('to')) ? one('to') : undefined;
  const courseId = /^[0-9a-f-]{36}$/i.test(one('courseId') ?? '') ? one('courseId') : undefined;
  if (fromDay || toDay) {
    const to = toDay ? new Date(utcDay(toDay, 1)) : new Date(Math.ceil(Date.now() / DAY) * DAY);
    const from = fromDay ? new Date(utcDay(fromDay)) : new Date(to.getTime() - 30 * DAY);
    return { from, to, courseId, days: undefined, fromDay, toDay };
  }
  // A preset covers whole UTC days ending today, so the chart's first and last bars are full days.
  const to = new Date(Math.floor(Date.now() / DAY) * DAY + DAY);
  return { from: new Date(to.getTime() - days * DAY), to, courseId, days, fromDay, toDay };
}

/** A change against the period before, as a trend chip; nothing when there is nothing to compare. */
function trend(current: number, previous: number | undefined) {
  if (previous === undefined || previous === 0) return undefined;
  const change = Math.round(((current - previous) / previous) * 100);
  return {
    label: (change > 0 ? '+' : '') + change + '%',
    direction: change > 0 ? ('up' as const) : change < 0 ? ('down' as const) : ('flat' as const),
  };
}

export default async function AnalyticsScreen({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<Search>;
}) {
  const t = await getTranslations({ locale, namespace: 'analytics' });
  const selling = await getTranslations({ locale, namespace: 'analytics.selling' });
  const query = await searchParams;
  const groupId = z.uuid().safeParse(query.groupId).data;
  const groups = await listGroups();
  const p = period(query);
  const valid = p.from < p.to;
  const span = p.to.getTime() - p.from.getTime();
  const before = { from: new Date(p.from.getTime() - span), to: p.from, courseId: p.courseId, groupId };
  const [data, previous, items, courses, schoolCurrency] = await Promise.all([
    valid ? analytics({ from: p.from, to: p.to, courseId: p.courseId, groupId }) : null,
    valid ? analytics(before) : null,
    valid ? salesByItem({ from: p.from, to: p.to, courseId: p.courseId }) : [],
    courseChoices(),
    getSetting('site.currency'),
  ]);
  const lastDay = new Date(p.to.getTime() - DAY);
  // Periods are whole UTC days, so their labels are UTC dates too.
  const utcDate = (at: Date) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(at);
  const shortDay = (day: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z'));
  const meta = utcDate(p.from) + ' – ' + utcDate(lastDay);
  const actions = (
    <>
      <PeriodTabs locale={locale} days={p.days} courseId={p.courseId} groupId={groupId} />
      <AnalyticsFilters
        locale={locale}
        days={p.days}
        from={p.fromDay}
        to={p.toDay}
        courseId={p.courseId}
        groups={groups}
        groupId={groupId}
        courses={courses}
      />
    </>
  );
  if (!data)
    return (
      <>
        <PageBar title={t('title')} actions={actions} />
        <PageBody>
          <Alert tone="warning" title={t('invalidPeriod')} className="w-fit max-w-full" />
        </PageBody>
      </>
    );
  const dayCount = Math.round(span / DAY);
  // One series per currency; amounts in different currencies are never added together.
  const currencies = [...new Set(data.revenue.map((r) => r.currency))].sort(
    (x, y) => Number(y === schoolCurrency) - Number(x === schoolCurrency),
  );
  const days: string[] = [];
  for (let at = p.from.getTime(); at < p.to.getTime(); at += DAY) days.push(new Date(at).toISOString().slice(0, 10));
  const series = currencies.map((currency) => {
    const byDay = new Map(data.revenue.filter((r) => r.currency === currency).map((r) => [r.day, r.amountMinor]));
    const points = days.map((day) => ({ day, amountMinor: byDay.get(day) ?? 0 }));
    const best = points.reduce((top, point) => (point.amountMinor > top.amountMinor ? point : top), points[0]);
    const before = previous?.revenue.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amountMinor, 0);
    return { currency, points, best, before, total: points.reduce((sum, x) => sum + x.amountMinor, 0) };
  });
  // A day's bar is retained revenue; a period whose sales were all refunded has nothing to plot.
  const charted = series.filter((s) => s.points.some((point) => point.amountMinor !== 0));
  const lessonsByCourse = data.courses
    .map((course) => {
      const lessons = data.lessons.filter((l) => l.courseId === course.courseId && l.reached > 0);
      const worst = lessons.reduce<(typeof lessons)[number] | null>(
        (top, l) => (l.dropOff > 0 && (!top || l.dropOff > top.dropOff) ? l : top),
        null,
      );
      return { ...course, lessons, worst };
    })
    .filter((course) => course.lessons.length);
  // Only what kept money ranks as sold: a sale refunded in full is no sale, and free enrolments are not sales.
  const ranked = items.filter((i) => i.amountMinor > 0);
  const itemMax = Math.max(1, ...ranked.map((i) => i.amountMinor));
  const topItem = ranked[0];
  const salesLine = t('salesLine', { sales: data.sales, free: data.free });
  const rated = data.courses.filter((c) => c.completionRate !== null);
  const sales = [...data.selling.sales].sort((x, y) => Number(y.currency === schoolCurrency) - Number(x.currency === schoolCurrency));
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  // "Where to improve": the few things in this period worth acting on, each with the way to act on it.
  // Names keep their own direction inside a sentence of the other script.
  const iso = (text: string) => '\u2068' + text + '\u2069';
  const tips: { key: string; tone: 'warning' | 'success'; text: string; href?: string; action?: string }[] = [];
  const worst = lessonsByCourse
    .filter((c) => c.worst)
    .map((c) => ({ course: c, lesson: c.worst! }))
    .sort((a, b) => b.lesson.dropOff / b.lesson.reached - a.lesson.dropOff / a.lesson.reached)[0];
  if (worst)
    tips.push({
      key: 'lesson',
      tone: 'warning',
      text: t('tipLesson', { lesson: iso(worst.lesson.title), course: iso(worst.course.title), count: worst.lesson.dropOff, reached: worst.lesson.reached }),
      href: '/' + locale + '/admin/courses/' + worst.course.courseId + '/lessons/' + worst.lesson.lessonId,
      action: t('tipLessonAction'),
    });
  const weakest = rated
    .filter((c) => c.enrolments >= 2 && c.completionRate! < 0.5)
    .sort((a, b) => a.completionRate! - b.completionRate!)[0];
  if (weakest)
    tips.push({
      key: 'course',
      tone: 'warning',
      text: t(weakest.completionRate ? 'tipCourse' : 'tipCourseNone', { course: iso(weakest.title), rate: percent(locale, weakest.completionRate!), enrolled: weakest.enrolments }),
      href: '/' + locale + '/admin/courses/' + weakest.courseId,
      action: t('tipCourseAction'),
    });
  const main = series[0];
  const change = main ? trend(main.total, main.before) : undefined;
  if (change?.direction === 'down')
    tips.push({ key: 'revenue', tone: 'warning', text: t('tipRevenue', { change: String(change.label).replace('-', '') }), href: '/' + locale + '/admin/coupons', action: t('tipRevenueAction') });
  if (!tips.length) tips.push({ key: 'fine', tone: 'success', text: t('tipNone') });
  return (
    <>
      <PageBar title={t('title')} meta={meta} actions={actions} />
      <PageBody>
        <StatRow className="xl:grid-cols-3">
          {series.length ? (
            series.slice(0, 1).map((s) => (
              <StatTile
                key={s.currency}
                art={art.payments}
                label={currencies.length > 1 ? t('revenueIn', { currency: s.currency }) : t('revenue')}
                detail={salesLine}
                trend={trend(s.total, s.before)}
                value={wholeMoney(locale, s.total, s.currency)}
              />
            ))
          ) : (
            <StatTile art={art.payments} label={t('revenue')} detail={salesLine} value={count(locale, 0)} />
          )}
          <StatTile
            art={art.people}
            label={t('enrolments')}
            detail={t('activeLine', { count: data.activeLearners })}
            trend={trend(data.enrolments, previous?.enrolments)}
            value={count(locale, data.enrolments)}
          />
          <StatTile
            art={art.certificate}
            label={t('completions')}
            detail={t('completionsDetail')}
            trend={trend(data.completions, previous?.completions)}
            value={count(locale, data.completions)}
          />
        </StatRow>

        <Panel icon={<Lightbulb aria-hidden />} title={t('tipsTitle')} info={t('tipsInfo')}>
          {/* A tip keeps room to read; when its box is narrow, the button goes under the text. */}
          <ul className="grid gap-3 lg:grid-cols-2">
            {tips.map((tip) => (
              <li
                key={tip.key}
                className={
                  'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md px-4 py-3 ' +
                  (tip.tone === 'warning' ? 'bg-warning-soft' : 'bg-success-soft') +
                  (tips.length === 1 ? ' lg:col-span-2' : '')
                }
              >
                <span className={'flex min-w-0 flex-1 basis-60 items-start gap-3 text-base text-fg'}>
                  {tip.tone === 'warning' ? (
                    <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
                  ) : (
                    <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
                  )}
                  {tip.text}
                </span>
                {tip.href ? (
                  <LinkButton variant="secondary" size="sm" href={tip.href} className="max-sm:w-full">
                    {tip.action}
                  </LinkButton>
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>

        {/* Sales: the money over time and what it was made of, with what sold beside it. */}
        <Panel icon={<ChartColumn aria-hidden />} title={t('salesTitle')} info={selling('info')}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="flex min-w-0 flex-col gap-5">
              {charted.length ? (
                charted.map((s) => (
                  <div key={s.currency} className="flex flex-col gap-3">
                    <p className="text-base text-fg-2">
                      {t('revenueSentence', {
                        total: money(locale, s.total, s.currency),
                        days: dayCount,
                        day: shortDay(s.best.day),
                        best: money(locale, s.best.amountMinor, s.currency),
                      })}
                    </p>
                    <RevenueChart
                      locale={locale}
                      currency={s.currency}
                      title={currencies.length > 1 ? t('revenueIn', { currency: s.currency }) : t('revenueChart')}
                      points={s.points}
                    />
                  </div>
                ))
              ) : (
                <div className="flex items-center gap-4 rounded-md bg-surface-2 px-4 py-3.5">
                  <img src={art.payments} alt="" aria-hidden className="size-10 shrink-0 object-contain" />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-base font-medium text-fg">{t('noPaidSales')}</span>
                    <span className="text-sm text-fg-3">{t('noPaidSalesText', { refunded: data.refunded, free: data.free })}</span>
                  </span>
                </div>
              )}
              {/* What was collected, one line per currency (the school's own first); never added across currencies. */}
              {sales.length || data.selling.subscriptions.length ? (
                <ul aria-label={selling('title')} className="flex flex-col divide-y divide-line border-t border-line">
                  {sales.map((row) => {
                    const parts = (
                      [
                        ['bundles', 'bundlesCount'],
                        ['plans', 'plansCount'],
                        ['affiliateSales', 'affiliateCount'],
                        ['recovered', 'recoveredCount'],
                      ] as const
                    )
                      .filter(([key]) => row[key] > 0)
                      .map(([key, message]) => selling(message, { count: row[key] }));
                    return (
                      <li key={row.currency} className="flex items-start justify-between gap-4 py-3.5">
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="text-base font-medium text-fg">
                            {sales.length > 1 ? selling('totalIn', { currency: row.currency }) : selling('total')}
                          </span>
                          <span className="text-sm text-fg-3">
                            {selling('split', { net: money(locale, row.net, row.currency), tax: money(locale, row.tax, row.currency) })}
                            {' · '}
                            {parts.length ? selling('extras', { list: list.format(parts) }) : selling('noExtras')}
                          </span>
                        </span>
                        <span className="num shrink-0 text-xl font-semibold tracking-tight text-fg">
                          {money(locale, row.total, row.currency)}
                        </span>
                      </li>
                    );
                  })}
                  {data.selling.subscriptions.map((row) => (
                    <li key={'plan-' + row.currency} className="flex items-start justify-between gap-4 py-3.5">
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-base font-medium text-fg">
                          {selling('memberships')}
                          {data.selling.subscriptions.length > 1 ? ' · ' + row.currency : ''}
                        </span>
                        <span className="text-sm text-fg-3">
                          {selling('membershipLine', { active: row.active, churn: row.churn })}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end">
                        <span className="num text-xl font-semibold tracking-tight text-fg">{money(locale, row.mrr, row.currency)}</span>
                        <span className="text-xs text-fg-3">{selling('perMonth')}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <section aria-labelledby="analytics-top" className="flex min-w-0 flex-col gap-3 max-lg:border-t max-lg:border-line max-lg:pt-5 lg:border-s lg:border-line lg:ps-6">
              <h3 id="analytics-top" className="flex items-center gap-2 text-base font-semibold text-fg">
                <ListOrdered aria-hidden className="size-4 text-fg-2" />
                {t('topTitle')}
              </h3>
              {topItem ? (
                <>
                  <p className="text-sm text-fg-2">
                    {t('topSentence', {
                      title: iso(topItem.title),
                      amount: money(locale, topItem.amountMinor, topItem.currency),
                      count: topItem.sold,
                    })}
                  </p>
                  <Bars
                    label={t('topTitle')}
                    limit={4}
                    items={ranked.map((item) => ({
                      key: item.title + item.currency,
                      label: item.title,
                      value: money(locale, item.amountMinor, item.currency),
                      detail: t('soldCount', { count: item.sold }),
                      share: item.amountMinor / itemMax,
                    }))}
                  />
                </>
              ) : (
                <p className="text-sm text-fg-3">{t('noneSold')}</p>
              )}
            </section>
          </div>
        </Panel>

        {/* How learners do: completion by course beside the lessons where they stop; both end together. */}
        <div className="grid items-stretch gap-5 lg:grid-cols-2">
          <Panel icon={<GraduationCap aria-hidden />} title={t('courses')} info={t('coursesText')} className="h-full">
            {rated.length ? (
              <>
                <p className="text-base text-fg-2">
                  {t('completionSentence', {
                    learners: data.enrolments,
                    finished: rated.reduce((sum, c) => sum + c.cohortCompleted, 0),
                  })}
                </p>
                <Bars
                  label={t('courses')}
                  limit={4}
                  items={rated.map((c) => ({
                    key: c.courseId,
                    label: c.title,
                    value: percent(locale, c.completionRate!),
                    detail: t('completedOf', { completed: c.cohortCompleted, enrolled: c.enrolments }),
                    share: c.completionRate!,
                    tone: 'success',
                  }))}
                />
              </>
            ) : (
              <EmptyState size="sm" title={t('noCourses')} />
            )}
          </Panel>
          <Panel icon={<TrendingDown aria-hidden />} title={t('lessons')} info={t('lessonsText')} className="h-full">
            {lessonsByCourse.length ? (
              <div className="flex flex-col gap-5">
                {lessonsByCourse.map((course, index) => (
                  <section
                    key={course.courseId}
                    aria-label={course.title}
                    className={'flex flex-col gap-3 ' + (index ? 'border-t border-line pt-5' : '')}
                  >
                    <div className="flex flex-col gap-0.5">
                      <h3 className="text-base font-semibold text-fg">{course.title}</h3>
                      <p className="text-sm text-fg-2">
                        {course.worst
                          ? t('dropSentence', { lesson: iso(course.worst.title), count: course.worst.dropOff, reached: course.worst.reached })
                          : t('noDrop')}
                      </p>
                    </div>
                    <Bars
                      label={t('lessons') + ': ' + course.title}
                      limit={4}
                      items={course.lessons.map((l) => ({
                        key: l.lessonId,
                        label: l.title,
                        value: l.dropOffRate === null ? '' : percent(locale, l.dropOffRate),
                        detail: t('lessonLine', { reached: l.reached, completed: l.cohortCompleted }),
                        share: l.dropOffRate ?? 0,
                        tone: 'warning',
                      }))}
                    />
                  </section>
                ))}
              </div>
            ) : (
              <EmptyState size="sm" title={t('noLessons')} />
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
}

'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Card, EmptyState, Skeleton, art, cn } from '@platform/ui';
import type { Locale } from '../../server/content';
import { SessionList, type Session } from '../parts/session-list';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * The month's live sessions as an agenda, as event pages list them, with a small month calendar
 * beside it on a computer that marks the days with sessions (each mark jumps to its row). Days
 * and times are in the viewer's own time zone, so both are drawn in the browser.
 */
export function MonthCalendar({
  locale,
  year,
  month,
  occurrences,
  monthTitle,
  signInHint,
}: {
  locale: Locale;
  year: number;
  month: number;
  occurrences: Session[];
  monthTitle: string;
  signInHint: React.ReactNode;
}) {
  const t = useTranslations('courses.events');
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);
  if (!ready) return <Skeleton className="h-72 w-full rounded-xl" />;
  const inMonth = occurrences.filter((o) => {
    const d = new Date(o.startsAt);
    return d.getFullYear() === year && d.getMonth() === month;
  });
  const first = new Map<string, Session>();
  for (const o of inMonth) {
    const k = dayKey(new Date(o.startsAt));
    if (!first.has(k)) first.set(k, o);
  }
  const start = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(start.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const number = new Intl.NumberFormat(locale);
  const today = dayKey(new Date());
  const calendar = (
    <Card role="region" aria-label={monthTitle} className="p-4 sm:p-5">
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="pb-1 text-xs font-medium text-fg-3">
            {weekday.format(new Date(2026, 1, 1 + i))}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const session = first.get(dayKey(d));
          const label = (
            <span
              className={cn(
                'num mx-auto flex size-8 items-center justify-center rounded-full text-sm',
                dayKey(d) === today && 'ring-1 ring-brand',
                session ? 'bg-brand-soft font-semibold text-on-brand-soft' : 'text-fg-2',
              )}
            >
              {number.format(d.getDate())}
            </span>
          );
          return session ? (
            <a key={i} href={`#event-${session.id}-${session.n}`} aria-label={`${fullDate.format(d)} · ${session.title}`} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {label}
            </a>
          ) : (
            <span key={i}>{label}</span>
          );
        })}
      </div>
    </Card>
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
      {inMonth.length > 0 && calendar}
      <section aria-label={t('list', { month: monthTitle })} className={cn('min-w-0 lg:col-start-2 lg:row-start-1', !inMonth.length && 'lg:self-stretch')}>
        {inMonth.length ? (
          <div className="grid gap-3">
            <SessionList locale={locale} sessions={inMonth} actions />
            {signInHint}
          </div>
        ) : (
          // An empty month's card is as tall as the calendar beside it, its message in the middle.
          <Card className="h-full justify-center">
            <EmptyState headingLevel={2} art={art.video} title={t('none')} description={t('noneText')} action={signInHint || undefined} />
          </Card>
        )}
      </section>
      {inMonth.length === 0 && calendar}
    </div>
  );
}

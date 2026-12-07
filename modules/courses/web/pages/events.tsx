import { getTranslations } from 'next-intl/server';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Container, LinkButton, PageHeader, UiLink, art } from '@platform/ui';
import { calendar } from '../../server/events';
import { PublicFrame } from '../../../../platform/frame/public';
import { pageLocale, staticMetadata, viewer } from '../lib/server';
import { MonthCalendar } from './events-client';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ month?: string }> };

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'events', '/events');
}

function monthOf(value: string | undefined) {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? '');
  const now = new Date();
  const year = match ? Number(match[1]) : now.getUTCFullYear();
  const month = match ? Number(match[2]) - 1 : now.getUTCMonth();
  return month >= 0 && month < 12 && year > 2000 && year < 2200 ? { year, month } : { year: now.getUTCFullYear(), month: now.getUTCMonth() };
}
const key = (year: number, month: number) => {
  const d = new Date(Date.UTC(year, month, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Live sessions by month: public ones for everyone, course ones for their learners. */
export default async function EventsPage({ params, searchParams }: Props) {
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.events' });
  const selectedMonth = (await searchParams).month;
  const { year, month } = monthOf(selectedMonth);
  const v = await viewer();
  // A day either side covers every time zone's view of the month.
  const from = new Date(Date.UTC(year, month, 1) - 86400000);
  const to = new Date(Date.UTC(year, month + 1, 1) + 86400000);
  const occurrences = await calendar(v?.id, from, to, locale);
  const title = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month, 1)));
  const eventsPath = `/${locale}/events` + (selectedMonth ? `?month=${key(year, month)}` : '');
  return (
    <PublicFrame locale={locale} path="/events">
      <Container className="flex flex-col gap-5 py-6 sm:py-8">
        <PageHeader icon={<img src={art.video} alt="" className="size-7 object-contain" />} title={t('title')} meta={t('lead')} />
        <div className="flex flex-wrap items-center gap-2 border-y border-line py-3">
          <LinkButton variant="secondary" size="icon-sm" href={`/${locale}/events?month=${key(year, month - 1)}`} aria-label={t('previousMonth')}>
            <ChevronLeft aria-hidden className="icon-dir" />
          </LinkButton>
          <p className="min-w-32 text-center text-base font-semibold text-fg" aria-live="polite">{title}</p>
          <LinkButton variant="secondary" size="icon-sm" href={`/${locale}/events?month=${key(year, month + 1)}`} aria-label={t('nextMonth')}>
            <ChevronRight aria-hidden className="icon-dir" />
          </LinkButton>
          <LinkButton variant="secondary" size="sm" href={`/${locale}/events`}>{t('today')}</LinkButton>
        </div>
        <MonthCalendar
          locale={locale}
          year={year}
          month={month}
          occurrences={occurrences}
          monthTitle={title}
          signInHint={!v && (
            <p className="text-sm text-fg-2">
              <UiLink href={`/${locale}/sign-in?next=${encodeURIComponent(eventsPath)}`} className="font-medium text-brand-text underline underline-offset-4">
                {t('signInLink')}
              </UiLink>{' '}{t('signInRest')}
            </p>
          )}
        />
      </Container>
    </PublicFrame>
  );
}

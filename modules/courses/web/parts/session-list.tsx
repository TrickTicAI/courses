'use client';

import { useTranslations } from 'next-intl';
import { CalendarPlus, Video } from 'lucide-react';
import { Badge, Card, LinkButton, cn } from '@platform/ui';
import { DateTile, EventTime } from './time';

export type Session = { id: string; n: number; courseId: string | null; title: string; url: string; startsAt: string; endsAt: string };

/**
 * Live sessions as an agenda, the way event pages list them: a calendar leaf with the day, the
 * session's name with who it is for, its time, and (with `actions`) joining and the calendar
 * file at the row's end. Two columns on a wide screen when it is a short preview.
 */
export function SessionList({
  locale,
  sessions,
  actions,
  className,
}: {
  locale: string;
  sessions: Session[];
  actions?: boolean;
  className?: string;
}) {
  const t = useTranslations('courses.events');
  const next = actions ? sessions.find((session) => Date.parse(session.endsAt) >= Date.now()) : undefined;
  const rows = (
    <ul className={cn(actions ? 'divide-y divide-line' : 'grid gap-3 md:grid-cols-2', className)}>
      {sessions.map((o) => (
        <li
          key={o.id + o.n}
          id={`event-${o.id}-${o.n}`}
          className={cn(
            'flex scroll-mt-24 flex-wrap items-center gap-x-3 gap-y-3 p-4 sm:gap-x-4 sm:px-5',
            !actions && 'rounded-lg bg-surface shadow-card',
          )}
        >
          <DateTile start={o.startsAt} locale={locale} />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <span dir="auto" className="max-w-full break-words text-base font-semibold leading-snug text-fg">{o.title}</span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <EventTime start={o.startsAt} end={o.endsAt} locale={locale} className="num text-xs text-fg-2" />
              <Badge tone={o.courseId ? 'brand' : 'neutral'}>{o.courseId ? t('course') : t('public')}</Badge>
            </div>
          </div>
          {actions && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <LinkButton variant={o === next ? 'primary' : 'secondary'} size="sm" href={o.url} target="_blank" rel="noopener noreferrer">
                <Video aria-hidden />
                {t('join')}
              </LinkButton>
              <LinkButton variant="plain" size="sm" href={`/api/courses/events/${o.id}/calendar?locale=${locale}`} download>
                <CalendarPlus aria-hidden />
                {t('addToCalendar')}
              </LinkButton>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
  return actions ? <Card>{rows}</Card> : rows;
}

'use client';

import * as React from 'react';

const subscribe = () => () => {};

/**
 * A moment as a visitor reads it: their own time zone, the day and the time to the minute
 * (never seconds or a zone name). The server cannot know the zone, so the server and the
 * hydrating browser both write UTC and the browser rewrites it in local time right after.
 *
 * `template` is a translated sentence with `{date}` where the moment goes ("Opens {date}");
 * pass the message with the literal value `'{date}'` for its date.
 */
export function LocalDate({
  value,
  locale,
  time = true,
  template,
  className,
}: {
  value: string | Date;
  locale: string;
  time?: boolean;
  template?: string;
  className?: string;
}) {
  const local = React.useSyncExternalStore(subscribe, () => true, () => false);
  const at = typeof value === 'string' ? new Date(value) : value;
  const text = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...(time ? { timeStyle: 'short' } : {}),
    ...(local ? {} : { timeZone: 'UTC' }),
  }).format(at);
  const moment = (
    <time dateTime={at.toISOString()} suppressHydrationWarning>
      {text}
    </time>
  );
  if (!template) return <span className={className}>{moment}</span>;
  const [before = '', after = ''] = template.split('{date}');
  return (
    <span className={className}>
      {before}
      {moment}
      {after}
    </span>
  );
}

'use client';

import * as React from 'react';
import { Ltr } from '@platform/ui';

/**
 * A date and time in the viewer's own time zone. The server renders the UTC
 * instant as a machine-readable <time>; the browser fills in the local words.
 */
export function EventTime({
  start,
  end,
  locale,
  className,
  dateOnly,
}: {
  start: string;
  end?: string;
  locale: string;
  className?: string;
  dateOnly?: boolean;
}) {
  // A range is the day in words, then its times kept left to right, so it reads "18:00 – 19:00" in Hebrew too.
  const [text, setText] = React.useState<{ day: string; time?: string } | null>(null);
  React.useEffect(() => {
    const from = new Date(start);
    if (dateOnly || !end) {
      const date = new Intl.DateTimeFormat(locale, dateOnly ? { dateStyle: 'long' } : { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      return setText({ day: date.format(from) });
    }
    const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
    setText({
      day: new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(from),
      time: `${time.format(from)} – ${time.format(new Date(end))}`,
    });
  }, [start, end, locale, dateOnly]);
  return (
    <time dateTime={start} className={className} suppressHydrationWarning>
      {text === null ? ' ' : text.time ? (
        <>
          {text.day} · <Ltr>{text.time}</Ltr>
        </>
      ) : (
        text.day
      )}
    </time>
  );
}

/** A calendar leaf for an event: the month over the day, in the viewer's time zone. */
export function DateTile({ start, locale }: { start: string; locale: string }) {
  const [parts, setParts] = React.useState<{ month: string; day: string } | null>(null);
  React.useEffect(() => {
    const date = new Date(start);
    setParts({
      month: new Intl.DateTimeFormat(locale, { month: 'short' }).format(date),
      day: new Intl.DateTimeFormat(locale, { day: 'numeric' }).format(date),
    });
  }, [start, locale]);
  return (
    <span aria-hidden className="flex size-14 shrink-0 flex-col items-center justify-center overflow-hidden rounded-md border border-line bg-surface">
      <span className="w-full bg-brand-soft py-0.5 text-center text-xs font-semibold text-on-brand-soft">{parts?.month ?? ' '}</span>
      <span className="num flex-1 content-center text-lg leading-none font-semibold text-fg">{parts?.day ?? ' '}</span>
    </span>
  );
}

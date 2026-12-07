'use client';

/* Same component as modules/billing/web/local-time.tsx (modules share code only through server-side public indexes). */
import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * A date in the viewer's own time zone. The server cannot know it, so the server and the
 * hydrating client both render UTC, and the browser re-renders in local time right after.
 */
export function LocalTime({
  value,
  locale,
  time = true,
  brief = false,
}: {
  value: string;
  locale: InterfaceLocale;
  time?: boolean;
  /** The day and month only ("Dec 6"), where the year is clear from beside it. */
  brief?: boolean;
}) {
  const local = useSyncExternalStore(subscribe, () => true, () => false);
  const text = new Intl.DateTimeFormat(locale, {
    ...(brief ? { month: 'short', day: 'numeric' } : { dateStyle: 'medium' }),
    ...(time && !brief ? { timeStyle: 'short' } : {}),
    ...(local ? {} : { timeZone: 'UTC' }),
  }).format(new Date(value));
  return <time dateTime={value}>{text}</time>;
}

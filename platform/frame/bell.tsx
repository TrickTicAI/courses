'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Bell } from 'lucide-react';
import { LinkButton, cn } from '@platform/ui';
import { COUNT_EVENT, type CountChange } from './count';

/**
 * The signed-in person's notifications, a bell beside the account menu, with how many are unread
 * (9+ past nine) in its accessible name. The count is asked for after the page loads, so pages
 * stay the same for everyone, and again when the tab comes back into view; the notifications page
 * announces it when the learner reads some.
 */
// The pop-up's code loads after the page; until then the bell is a plain link to the full page.
const BellPopover = React.lazy(() => import('./bell-popover'));

export function NotificationBell({
  href,
  label,
  current,
  count: api,
  latest,
  className,
}: {
  href: string;
  label: string;
  current?: boolean;
  /** The place's count API (its navigation entry's `count`). */
  count?: string;
  /** The place's API for the pop-up's newest entries (its navigation entry's `latest`). */
  latest?: string;
  className?: string;
}) {
  const t = useTranslations('core.frame');
  const [count, setCount] = React.useState(0);
  // The name says exactly what the badge shows (label in name, WCAG 2.5.3).
  const shown = count > 9 ? '9+' : String(count);
  React.useEffect(() => {
    if (!api) return;
    let live = true;
    const load = () =>
      fetch(api, { credentials: 'same-origin', cache: 'no-store' })
        .then((response) => (response.ok ? (response.json() as Promise<{ count: number }>) : null))
        .then((body) => {
          if (live && body && Number.isSafeInteger(body.count)) setCount(Math.max(0, body.count));
        })
        .catch(() => undefined);
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<CountChange>).detail;
      if (detail?.api === api) setCount(Math.max(0, detail.count));
    };
    const visible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    window.addEventListener(COUNT_EVENT, changed);
    document.addEventListener('visibilitychange', visible);
    return () => {
      live = false;
      window.removeEventListener(COUNT_EVENT, changed);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [api]);
  const name = count ? t('unreadNotifications', { label, count, shown }) : label;
  const badge = count ? (
    <span
      aria-hidden
      data-slot="bell-count"
      dir="ltr"
      className="num absolute -end-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-danger-fill px-1 text-xs leading-none font-semibold text-on-danger ring-2 ring-surface"
    >
      {shown}
    </span>
  ) : null;
  const look = cn('relative rounded-full aria-[current=page]:bg-brand-soft aria-[current=page]:text-on-brand-soft', className);
  const link = (
    <LinkButton variant="plain" size="icon" href={href} aria-label={name} aria-current={current ? 'page' : undefined} className={look}>
      <Bell aria-hidden />
      {badge}
    </LinkButton>
  );
  // On the notifications page itself the bell stays the link that marks where you are.
  if (!latest || current) return link;
  return (
    <React.Suspense fallback={link}>
      <BellPopover api={latest} href={href} name={name} className={look} onCount={setCount}>
        <Bell aria-hidden />
        {badge}
      </BellPopover>
    </React.Suspense>
  );
}

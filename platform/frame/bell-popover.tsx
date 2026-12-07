'use client';

import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Button, PopoverContent, Popover, PopoverTitle, PopoverTrigger, Skeleton, UiLink, cn } from '@platform/ui';

/** `markRead` takes `PATCH {"action":"read"}`: opening an entry from the pop-up counts as reading it. */
type Entry = { id: string; kind: string; text: string; href: string | null; read: boolean; markRead?: string; createdAt: string };
type Feed = { unread: number; items: Entry[] };

/**
 * The bell's pop-up: the newest few notifications, each leading where it is about, and the way to
 * the full page. Asked for each time it opens, so it is never stale; the count follows the answer.
 */
export default function BellPopover({
  api,
  href,
  name,
  className,
  onCount,
  children,
}: {
  api: string;
  href: string;
  /** The bell's accessible name, with the unread count. */
  name: string;
  className?: string;
  onCount: (count: number) => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('core.frame');
  const locale = useLocale();
  const [open, setOpen] = React.useState(false);
  const [feed, setFeed] = React.useState<Feed | 'loading' | 'failed'>('loading');
  React.useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`${api}?locale=${encodeURIComponent(locale)}`, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<Feed>) : Promise.reject(new Error(String(response.status)))))
      .then((body) => {
        setFeed(body);
        onCount(body.unread);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeed('failed');
      });
    return () => controller.abort();
  }, [open, api, locale, onCount]);
  const when = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const close = () => setOpen(false);
  const opened = (item: Entry) => {
    if (!item.read && item.markRead && typeof feed === 'object') {
      // keepalive: the request outlives the navigation the click starts.
      void fetch(item.markRead, {
        method: 'PATCH',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read' }),
      }).catch(() => undefined);
      const unread = Math.max(0, feed.unread - 1);
      setFeed({ unread, items: feed.items.map((x) => (x.id === item.id ? { ...x, read: true } : x)) });
      onCount(unread);
    }
    close();
  };
  // Focus starts on the heading, so Tab goes to the newest notification even while they load.
  const heading = React.useRef<HTMLHeadingElement>(null);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="plain" size="icon" aria-label={name} className={className} />}>{children}</PopoverTrigger>
      <PopoverContent align="end" initialFocus={heading} className="flex w-88 flex-col p-0">
        <PopoverTitle ref={heading} tabIndex={-1} className="border-b border-line px-4 py-3 outline-none">{t('bellLatest')}</PopoverTitle>
        {feed === 'loading' ? (
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : feed === 'failed' ? (
          <p role="alert" className="px-4 py-5 text-sm text-fg-2">{t('bellFailed')}</p>
        ) : feed.items.length === 0 ? (
          <p className="px-4 py-5 text-sm text-fg-2">{t('bellEmpty')}</p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {feed.items.map((item) => {
              const row = (
                <>
                  <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-full', item.read ? 'bg-transparent' : 'bg-brand')} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={cn('line-clamp-2 text-sm text-fg', !item.read && 'font-medium')}>
                      <bdi>{item.text}</bdi>
                    </span>
                    <span className="text-xs text-fg-3">
                      {item.kind} · <time dateTime={item.createdAt}>{when.format(new Date(item.createdAt))}</time>
                    </span>
                  </span>
                </>
              );
              const look = 'flex items-start gap-3 px-4 py-3';
              return (
                <li key={item.id} className="border-b border-line last:border-b-0">
                  <UiLink
                    href={item.href ?? href}
                    onClick={() => opened(item)}
                    className={cn(look, 'outline-none hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset')}
                  >
                    {row}
                  </UiLink>
                </li>
              );
            })}
          </ul>
        )}
        <UiLink
          href={href}
          onClick={close}
          className="flex min-h-11 items-center justify-center gap-1 border-t border-line px-4 text-sm font-medium text-brand-text outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {t('bellSeeAll')}
          <ArrowRight aria-hidden className="icon-dir size-4" />
        </UiLink>
      </PopoverContent>
    </Popover>
  );
}

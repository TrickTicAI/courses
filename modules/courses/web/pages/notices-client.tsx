'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Award, BookOpen, CalendarDays, Check, CheckCheck, Megaphone, X } from 'lucide-react';
import { Badge, Button, Card, IconButton, LinkButton, cn, toast } from '@platform/ui';
import type { Locale } from '../../server/content';
import { call, useErrorText } from '../lib/client';
import { EventTime } from '../parts/time';
import { announceCount } from '../../../../platform/frame/count';

type Notice = {
  id: string;
  type: 'access' | 'reminder' | 'certificate' | 'announcement' | 'unlock' | 'reviewed' | 'reply';
  title: string;
  reference: string;
  read: boolean;
  createdAt: string;
};

const ICON = {
  unlock: <BookOpen aria-hidden />,
  reviewed: <CheckCheck aria-hidden />,
  reply: <Megaphone aria-hidden />,
  access: <BookOpen aria-hidden />,
  reminder: <CalendarDays aria-hidden />,
  certificate: <Award aria-hidden />,
  announcement: <Megaphone aria-hidden />,
};

/** Notifications with read and dismiss; keeps the header's unread count in step. */
export function NoticeList({ locale, initial, unread: initialUnread, compact }: { locale: Locale; initial: Notice[]; unread: number; compact?: boolean }) {
  const t = useTranslations('courses.notifications');
  const errorText = useErrorText();
  const [items, setItems] = React.useState(initial);
  const [unread, setUnread] = React.useState(initialUnread);
  const announce = (n: number) => {
    setUnread(n);
    announceCount('/api/courses/notifications/unread', n);
  };
  const target = (n: Notice) =>
    n.type === 'access'
      ? `/${locale}/my-courses`
      : n.type === 'certificate'
        ? `/${locale}/certificates`
        : n.type === 'reminder'
          ? `/${locale}/events`
          : ['unlock', 'reviewed', 'reply'].includes(n.type)
            ? `/${locale}/learn/${n.reference}`
            : null;

  async function mark(n: Notice, action: 'read' | 'dismiss') {
    try {
      await call('PATCH', `/api/courses/notifications/${n.id}`, { action });
      const wasUnread = !n.read;
      setItems((list) => (action === 'dismiss' ? list.filter((x) => x.id !== n.id) : list.map((x) => (x.id === n.id ? { ...x, read: true } : x))));
      if (wasUnread) announce(Math.max(0, unread - 1));
      if (action === 'dismiss') toast.success(t('dismissed'));
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  /** Mark one read and dismiss it: at the row's end on a computer, on its Open line on a phone. */
  const actions = (n: Notice) => (
    <>
      {!n.read ? (
        <IconButton label={`${t('markRead')}: ${n.title}`} onClick={() => mark(n, 'read')}>
          <Check aria-hidden />
        </IconButton>
      ) : null}
      <IconButton label={`${t('dismiss')}: ${n.title}`} onClick={() => mark(n, 'dismiss')}>
        <X aria-hidden />
      </IconButton>
    </>
  );

  async function markAll() {
    const pending = items.filter((n) => !n.read);
    for (const n of pending) await call('PATCH', `/api/courses/notifications/${n.id}`, { action: 'read' }).catch(() => undefined);
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    announce(Math.max(0, unread - pending.length));
  }

  return (
    <div className="flex flex-col gap-3">
      <Card className="overflow-hidden">
        {!compact ? (
          // The list's own header: how many are unread, and the one action on all of them.
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
            <span role="status" className="text-sm font-medium text-fg-2">{t('unread', { count: unread })}</span>
            {items.some((n) => !n.read) ? (
              <Button variant="ghost" size="sm" onClick={markAll}>
                <CheckCheck aria-hidden />
                {t('markAllRead')}
              </Button>
            ) : null}
          </div>
        ) : null}
        <ul>
          {items.map((n) => {
            const href = target(n);
            return (
              <li key={n.id} className="relative flex items-start gap-3 border-b border-line px-4 py-4 last:border-b-0">
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-md [&_svg]:size-5', n.read ? 'bg-surface-2 text-fg-3' : 'bg-brand-soft text-on-brand-soft')}>{ICON[n.type]}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm text-fg-3">
                    {t(`types.${n.type}`)}
                    {!n.read ? <Badge tone="brand">{t('new')}</Badge> : null}
                    <EventTime start={n.createdAt} locale={locale} />
                  </span>
                  <span className={cn('text-base text-fg', !n.read && 'font-medium')}>
                    {/* A name alone (a course, a lesson) gets its sentence; a reply or a review is its own message. */}
                    {t.has(`summaries.${n.type}`) ? t(`summaries.${n.type}`, { title: `\u2068${n.title}\u2069` }) : n.title}
                  </span>
                  {/* Open, then (on a phone) the row's actions on the same line, so the message keeps the width. */}
                  <div className="flex items-center gap-2 max-sm:-me-2">
                    {href && !compact ? (
                      <LinkButton variant="link" href={href} className="w-fit text-sm" onClick={() => !n.read && mark(n, 'read')}>
                        {t('open')}
                      </LinkButton>
                    ) : null}
                    <div className="ms-auto flex items-center sm:hidden">{actions(n)}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center max-sm:hidden">{actions(n)}</div>
              </li>
            );
          })}
        </ul>
      </Card>
      {compact ? <span className="sr-only">{t('unread', { count: unread })}</span> : null}
    </div>
  );
}

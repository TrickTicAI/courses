'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { CalendarDays, CalendarPlus, Check, Copy, ExternalLink, MoreHorizontal, Pencil, Plus, Trash2, Video } from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  FieldGrid,
  FieldInline,
  FieldLabel,
  FindPill,
  IconButton,
  InfoTip,
  Input,
  LinkButton,
  Ltr,
  PageBar,
  PageBody,
  PageColumns,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tab,
  Tabs,
  TabsList,
  art,
  cn,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import { call, useErrorText } from '../lib/client';
import { DateTile } from '../parts/time';
import { LOCALES, pick } from './curriculum-store';

type Series = {
  id: string;
  version: number;
  courseId: string | null;
  titles: Partial<Record<Locale, string>>;
  url: string;
  startsAt: string;
  durationMinutes: number;
  intervalDays: number;
  occurrences: number;
  reminderMinutes: number;
};
type Draft = Omit<Series, 'id' | 'version' | 'startsAt'> & { id?: string; version?: number; local: string };

/** A UTC instant as the value of a datetime-local field in this browser's zone. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EventDialog({
  draft: initial,
  courses,
  onClose,
  onSaved,
}: {
  draft: Draft;
  courses: { id: string; title: string }[];
  onClose: () => void;
  onSaved: (series: Series) => void;
}) {
  const t = useTranslations('courses.admin');
  const errorText = useErrorText();
  const [draft, setDraft] = React.useState(initial);
  const [repeat, setRepeat] = React.useState(initial.occurrences > 1);
  const [pending, setPending] = React.useState(false);
  const defaultTitle: Locale = initial.titles.en ? 'en' : initial.titles.he ? 'he' : (LOCALES.find((l) => initial.titles[l]) ?? 'en');
  const [lang, setLang] = React.useState<Locale>(defaultTitle);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const audience = [{ value: 'public', label: t('events.everyone') }, ...courses.map((c) => ({ value: c.id, label: c.title }))];
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const int = (value: string, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(value) || min)));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const input = {
      courseId: draft.courseId,
      titles: Object.fromEntries(LOCALES.flatMap((l) => (draft.titles[l]?.trim() ? [[l, draft.titles[l]!.trim()]] : []))),
      url: draft.url.trim(),
      startsAt: new Date(draft.local).toISOString(),
      durationMinutes: draft.durationMinutes,
      intervalDays: repeat ? draft.intervalDays : 7,
      occurrences: repeat ? draft.occurrences : 1,
      reminderMinutes: draft.reminderMinutes,
    };
    try {
      const saved = draft.id
        ? await call<{ id: string; version: number }>('PUT', `/api/admin/courses/events/${draft.id}`, { ...input, version: draft.version })
        : await call<{ id: string; version: number }>('POST', '/api/admin/courses/events', input);
      toast.success(t('events.saved'));
      onSaved({ ...input, ...saved });
    } catch (e) {
      toast.error(errorText(e));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{draft.id ? t('events.edit') : t('events.new')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-5">
          <DialogBody className="flex flex-col gap-5">
            <Field>
              <FieldLabel className="flex w-full flex-wrap items-center justify-between gap-2">
                <span>
                  {t('events.titleLabel')} · {t(`languages.${lang}`)}
                </span>
              </FieldLabel>
              <Input
                autoFocus
                value={draft.titles[lang] ?? ''}
                onChange={(e) => set('titles', { ...draft.titles, [lang]: e.target.value })}
                maxLength={200}
                required={!LOCALES.some((l) => draft.titles[l]?.trim())}
                placeholder={lang === defaultTitle ? undefined : draft.titles[defaultTitle]}
                dir={direction(lang)}
                lang={lang}
              />
            </Field>
            <Tabs value={lang} onValueChange={(v) => setLang(v as Locale)} className="-mt-2">
              <TabsList aria-label={t('language')}>
                {LOCALES.map((l) => (
                  <Tab key={l} value={l}>
                    {t(`languages.${l}`)}
                    {draft.titles[l]?.trim() ? <Check aria-label={t('announcements.written')} className="text-success" /> : null}
                  </Tab>
                ))}
              </TabsList>
            </Tabs>
            <FieldGrid>
              <Field>
                <FieldLabel>{t('events.course')}</FieldLabel>
                <Select items={audience} value={draft.courseId ?? 'public'} onValueChange={(v) => set('courseId', v === 'public' || !v ? null : String(v))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {audience.map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>{t('events.url')}</FieldLabel>
                <Input type="url" value={draft.url} onChange={(e) => set('url', e.target.value)} required pattern="https://.+" dir="ltr" maxLength={2048} placeholder="https://" />
              </Field>
              <Field>
                <FieldLabel className="flex items-center gap-1">
                  {t('events.starts')}
                  <InfoTip about={t('events.starts')}>{t('events.startsHint', { zone })}</InfoTip>
                </FieldLabel>
                <Input type="datetime-local" value={draft.local} onChange={(e) => set('local', e.target.value)} required dir="ltr" />
              </Field>
              <Field>
                <FieldLabel>{t('events.duration')}</FieldLabel>
                <Input type="number" min={1} max={1440} value={draft.durationMinutes} onChange={(e) => set('durationMinutes', int(e.target.value, 1, 1440))} className="num w-28" />
              </Field>
            </FieldGrid>
            <div className="flex flex-col gap-4 rounded-lg border border-line p-4">
              <FieldInline className="items-center justify-between gap-3">
                <FieldLabel>{t('events.repeat')}</FieldLabel>
                <Switch checked={repeat} onCheckedChange={setRepeat} />
              </FieldInline>
              {repeat ? (
                <div className="flex flex-wrap gap-x-5 gap-y-4">
                  <Field>
                    <FieldLabel>{t('events.interval')}</FieldLabel>
                    <Input type="number" min={1} max={365} value={draft.intervalDays} onChange={(e) => set('intervalDays', int(e.target.value, 1, 365))} className="num w-24" />
                  </Field>
                  <Field>
                    <FieldLabel>{t('events.occurrences')}</FieldLabel>
                    <Input type="number" min={2} max={52} value={draft.occurrences} onChange={(e) => set('occurrences', int(e.target.value, 2, 52))} className="num w-24" />
                  </Field>
                </div>
              ) : null}
            </div>
            <Field>
              <FieldLabel className="flex items-center gap-1">
                {t('events.reminder')}
                <InfoTip about={t('events.reminder')}>{t('events.reminderHint')}</InfoTip>
              </FieldLabel>
              <Input type="number" min={0} max={10080} value={draft.reminderMinutes} onChange={(e) => set('reminderMinutes', int(e.target.value, 0, 10080))} className="num w-28" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" variant="primary" size="lg" block disabled={pending}>
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const DAY = 86_400_000;

/** The day in words, then the time range kept left to right so it reads "17:00 – 18:00" in Hebrew too. */
function SessionTime({ start, minutes, locale }: { start: number; minutes: number; locale: string }) {
  const [text, setText] = React.useState<{ day: string; time: string } | null>(null);
  React.useEffect(() => {
    const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
    setText({
      day: new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(start),
      time: `${time.format(start)} – ${time.format(start + minutes * 60_000)}`,
    });
  }, [start, minutes, locale]);
  return (
    <time dateTime={new Date(start).toISOString()} className="num truncate text-sm font-normal text-fg-3" suppressHydrationWarning>
      {text ? (
        <>
          {text.day} · <Ltr>{text.time}</Ltr>
        </>
      ) : (
        ' '
      )}
    </time>
  );
}

/** The series' next session from `now` (or its last one once it has ended) and whether it has ended. */
function nextOf(s: Series, now: number) {
  const first = Date.parse(s.startsAt);
  for (let i = 0; i < s.occurrences; i++) {
    const start = first + i * s.intervalDays * DAY;
    if (start + s.durationMinutes * 60_000 > now) return { start, index: i, ended: false };
  }
  return { start: first + (s.occurrences - 1) * s.intervalDays * DAY, index: s.occurrences - 1, ended: true };
}

/** The day it starts, said relative to now ("in 3 days", "tomorrow"), filled in by the browser. */
function StartsIn({ start, now, locale }: { start: number; now: number; locale: string }) {
  const [text, setText] = React.useState<string | null>(null);
  React.useEffect(() => {
    const day = (ms: number) => {
      const d = new Date(ms);
      return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    };
    const days = Math.round((day(start) - day(now)) / DAY);
    setText(new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day'));
  }, [start, now, locale]);
  return <span suppressHydrationWarning>{text ?? ' '}</span>;
}

/** The side column's first card: the next session with its meeting link, ready to copy or add to a calendar. */
function NextSession({
  session,
  now,
  locale,
  title,
  audience,
  onEdit,
}: {
  session?: Series & { next: { start: number; index: number; ended: boolean } };
  now: number;
  locale: Locale;
  title: string;
  audience: string;
  onEdit: () => void;
}) {
  const t = useTranslations('courses.admin.events');
  async function copy() {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.url);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }
  return (
    <Panel icon={<Video />} title={t('nextTitle')}>
      {session ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <DateTile start={new Date(session.next.start).toISOString()} locale={locale} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-start text-base font-semibold text-fg">
                <bdi>{title}</bdi>
              </p>
              <SessionTime start={session.next.start} minutes={session.durationMinutes} locale={locale} />
            </div>
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <dt className="text-fg-3">{t('when')}</dt>
            <dd className="text-fg">
              {session.next.start <= now ? t('live') : <StartsIn start={session.next.start} now={now} locale={locale} />}
            </dd>
            <dt className="text-fg-3">{t('columns.audience')}</dt>
            <dd dir="auto" className="truncate text-fg">
              {audience}
            </dd>
            <dt className="text-fg-3">{t('columns.repeat')}</dt>
            <dd className="text-fg">
              {session.occurrences > 1
                ? `${t('repeats', { days: session.intervalDays, count: session.occurrences })} · ${t('sessionOf', { n: session.next.index + 1, count: session.occurrences })}`
                : t('once')}
            </dd>
          </dl>
          <div className="flex min-w-0 items-center gap-1 rounded-md border border-line bg-canvas ps-3">
            <Ltr className="min-w-0 flex-1 truncate text-sm text-fg-2">{session.url.replace(/^https:\/\//, '')}</Ltr>
            <IconButton label={t('copyLink')} onClick={copy}>
              <Copy aria-hidden />
            </IconButton>
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton variant="secondary" size="sm" href={`/api/courses/events/${session.id}/calendar?locale=${locale}`} download className="flex-1">
              <CalendarPlus aria-hidden />
              {t('calendar')}
            </LinkButton>
            <Button variant="ghost" size="sm" onClick={onEdit} className="flex-1">
              <Pencil aria-hidden />
              {t('edit')}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-base text-fg-3">{t('stats.none')}</p>
      )}
    </Panel>
  );
}

/** This month at a glance: each day with a session gets a filled dot; today is ringed. Drawn by the browser, in its time zone. */
function MonthCalendar({ series, now, locale, week }: { series: Series[]; now: number; locale: Locale; week: number }) {
  const t = useTranslations('courses.admin.events');
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);
  const today = new Date(now);
  const year = today.getFullYear(),
    month = today.getMonth();
  const first = new Date(year, month, 1);
  const length = new Date(year, month + 1, 0).getDate();
  // Weeks start on Sunday where the school's languages do (Hebrew, US English), Monday elsewhere.
  const sunday = locale === 'he' || locale === 'en';
  const lead = (first.getDay() + (sunday ? 0 : 6)) % 7;
  const busy = new Set<number>();
  for (const s of series) {
    const start = Date.parse(s.startsAt);
    for (let i = 0; i < s.occurrences; i++) {
      const d = new Date(start + i * s.intervalDays * DAY);
      if (d.getFullYear() === year && d.getMonth() === month) busy.add(d.getDate());
    }
  }
  const names = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2026, 1, (sunday ? 1 : 2) + i)),
  );
  const number = new Intl.NumberFormat(locale);
  return (
    <Panel
      icon={<CalendarDays />}
      title={ready ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(first) : t('month')}
      count={t('weekCount', { count: week })}
    >
      {ready ? (
        <div className="grid grid-cols-7 gap-y-1 text-center text-sm" role="presentation">
          {names.map((n, i) => (
            <span key={i} aria-hidden className="pb-1 text-xs font-medium text-fg-3">
              {n}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={'lead' + i} />
          ))}
          {Array.from({ length }, (_, i) => {
            const day = i + 1;
            const has = busy.has(day);
            const isToday = day === today.getDate();
            return (
              <span key={day} className="flex justify-center">
                <span
                  className={cn(
                    'num flex size-8 items-center justify-center rounded-full',
                    has ? 'bg-brand font-semibold text-on-brand' : 'text-fg-2',
                    isToday && !has && 'ring-1 ring-line-strong text-fg',
                    isToday && has && 'ring-2 ring-ring ring-offset-2 ring-offset-surface',
                  )}
                >
                  {number.format(day)}
                </span>
              </span>
            );
          })}
        </div>
      ) : (
        <div className="h-64" />
      )}
    </Panel>
  );
}

export function EventManager({
  locale,
  initial,
  courses,
  now: serverNow,
}: {
  locale: Locale;
  initial: Series[];
  courses: { id: string; title: string }[];
  now: string;
}) {
  const t = useTranslations('courses.admin');
  const errorText = useErrorText();
  const [series, setSeries] = React.useState(initial);
  const [editing, setEditing] = React.useState<Draft | null>(null);
  const [deleting, setDeleting] = React.useState<Series | null>(null);
  const [query, setQuery] = React.useState('');
  const now = Date.parse(serverNow);
  const number = new Intl.NumberFormat(locale);
  const title = (s: Series) => pick(s.titles, locale, locale === 'he' ? 'en' : 'he');
  const courseTitle = new Map(courses.map((c) => [c.id, c.title]));
  const blank = (): Draft => {
    const start = new Date(Date.now() + 86400000);
    start.setMinutes(0, 0, 0);
    return { courseId: null, titles: {}, url: '', local: toLocalInput(start.toISOString()), durationMinutes: 60, intervalDays: 7, occurrences: 1, reminderMinutes: 60 };
  };
  const rows = series
    .map((s) => ({ ...s, next: nextOf(s, now) }))
    .sort((a, b) => (a.next.ended === b.next.ended ? (a.next.ended ? b.next.start - a.next.start : a.next.start - b.next.start) : a.next.ended ? 1 : -1));
  const q = query.trim().toLocaleLowerCase();
  const visible = rows.filter(
    (r) => !q || Object.values(r.titles).join(' ').toLocaleLowerCase().includes(q),
  );
  const week = rows.reduce((n, r) => {
    const first = Date.parse(r.startsAt);
    let k = 0;
    for (let i = 0; i < r.occurrences; i++) {
      const start = first + i * r.intervalDays * DAY;
      if (start >= now && start < now + 7 * DAY) k++;
    }
    return n + k;
  }, 0);
  const soonest = rows.find((r) => !r.next.ended);
  const upcoming = visible.filter((r) => !r.next.ended);
  const ended = visible.filter((r) => r.next.ended);
  type Row = (typeof rows)[number];
  const state = (s: Row) =>
    s.next.ended ? (
      <Badge>{t('events.ended')}</Badge>
    ) : s.next.start <= now ? (
      <Badge tone="danger" dot>
        {t('events.live')}
      </Badge>
    ) : s.next.start - now < 2 * DAY ? (
      <Badge tone="warning" dot>
        {t('events.soon')}
      </Badge>
    ) : (
      <Badge tone="success" dot>
        {t('events.scheduled')}
      </Badge>
    );
  const repeats = (s: Row) => (s.occurrences > 1 ? t('events.repeats', { days: s.intervalDays, count: s.occurrences }) : t('events.once'));
  const audience = (s: Row) => (s.courseId ? courseTitle.get(s.courseId) ?? '' : t('events.public'));
  const menu = (s: Row) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={`${t('events.columns.actions')}: ${title(s)}`} />}>
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => setEditing({ ...s, local: toLocalInput(s.startsAt) })}>
          <Pencil aria-hidden />
          {t('events.edit')}
        </DropdownMenuItem>
        <DropdownMenuLinkItem render={<a href={`/api/courses/events/${s.id}/calendar?locale=${locale}`} download />}>
          <CalendarPlus aria-hidden />
          {t('events.calendar')}
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<a href={s.url} target="_blank" rel="noopener noreferrer" />}>
          <ExternalLink aria-hidden />
          {t('events.open')}
        </DropdownMenuLinkItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="danger" onClick={() => setDeleting(s)}>
          <Trash2 aria-hidden />
          {t('events.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const grid = 'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,13rem)_6.5rem_auto] sm:gap-x-4 sm:px-5';
  // A session: its date leaf, its name and time, then (on a phone, under the time) its state and how often it repeats.
  const row = (s: Row) => (
    <li key={s.id} className={cn(grid, 'py-3')}>
      <DateTile start={new Date(s.next.start).toISOString()} locale={locale} />
      <span className="flex min-w-0 flex-col gap-0.5">
        {/* In the title's own direction (so a cut title loses its end), aligned to the page's start. */}
        <span className="flex min-w-0">
          <span dir="auto" className="line-clamp-2 min-w-0 break-words font-semibold text-fg">
            {title(s)}
          </span>
        </span>
        <SessionTime start={s.next.start} minutes={s.durationMinutes} locale={locale} />
        <span className="truncate text-sm text-fg-3 max-sm:hidden">
          {repeats(s)}
          {s.occurrences > 1 && !s.next.ended ? ` · ${t('events.sessionOf', { n: s.next.index + 1, count: s.occurrences })}` : null}
        </span>
        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-3 sm:hidden">
          {state(s)}
          <span dir="auto" className="min-w-0 break-words">{s.courseId ? audience(s) : repeats(s)}</span>
        </span>
      </span>
      <span className="flex min-w-0 justify-center max-sm:hidden">
        {/* The course's whole name, up to two lines, centred under its column title. */}
        <span dir="auto" className={cn('line-clamp-2 text-center text-sm', s.courseId ? 'text-fg-2' : 'text-fg-3')}>
          {audience(s)}
        </span>
      </span>
      <span className="flex justify-center max-sm:hidden">{state(s)}</span>
      {menu(s)}
    </li>
  );
  const group = (label: string, list: Row[]) =>
    list.length ? (
      <section aria-label={label}>
        <h3 className="flex items-center gap-2 border-b border-line bg-surface-2 px-5 py-1.5 text-xs font-medium text-fg-3">
          {label}
          <span className="num">{number.format(list.length)}</span>
        </h3>
        <ul className="divide-y divide-line">{list.map(row)}</ul>
      </section>
    ) : null;
  const create = (
    <Button variant="primary" onClick={() => setEditing(blank())}>
      <Plus aria-hidden />
      {t('events.new')}
    </Button>
  );
  return (
    <>
      <PageBar title={t('events.title')} count={series.length ? t('events.meta', { count: series.length }) : undefined} actions={series.length ? create : undefined} />
      <PageBody>
        {series.length ? (
          <PageColumns
            asideLabel={t('events.nextTitle')}
            aside={
              <>
                <NextSession
                  session={soonest}
                  now={now}
                  locale={locale}
                  title={soonest ? title(soonest) : ''}
                  audience={soonest ? audience(soonest) : ''}
                  onEdit={() => soonest && setEditing({ ...soonest, local: toLocalInput(soonest.startsAt) })}
                />
                <MonthCalendar series={rows} now={now} locale={locale} week={week} />
              </>
            }
          >
            <Panel
              flush
              icon={<CalendarDays />}
              title={t('events.schedule')}
              count={number.format(visible.length)}
              toolbar={<FindPill label={t('events.search')} value={query} onValueChange={setQuery} />}
            >
              <div aria-hidden className={cn(grid, 'border-b border-line py-2 text-xs font-medium text-fg-3 max-sm:hidden')}>
                <span className="w-14" />
                <span>{t('events.columns.title')}</span>
                <span className="text-center">{t('events.columns.audience')}</span>
                <span className="text-center">{t('events.columns.state')}</span>
                <span className="w-8" />
              </div>
              {visible.length ? (
                <>
                  {group(t('events.view.upcoming'), upcoming)}
                  {group(t('events.view.past'), ended)}
                </>
              ) : (
                <EmptyState art={art.search} size="sm" title={t('events.noMatch')} />
              )}
            </Panel>
          </PageColumns>
        ) : (
          <Panel>
            <EmptyState art={art.sprout} title={t('events.empty')} description={t('events.emptyText')} action={create} />
          </Panel>
        )}
      </PageBody>
      {editing ? (
        <EventDialog
          draft={editing}
          courses={courses}
          onClose={() => setEditing(null)}
          onSaved={(s) => {
            setSeries((list) => [...list.filter((x) => x.id !== s.id), s].sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
            setEditing(null);
          }}
        />
      ) : null}
      {deleting ? (
        <Dialog open onOpenChange={(o) => !o && setDeleting(null)}>
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>{t('events.deleteTitle', { title: title(deleting) })}</DialogTitle>
              <DialogDescription>{t('events.deleteText')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="danger"
                size="lg"
                block
                onClick={async () => {
                  try {
                    await call('DELETE', `/api/admin/courses/events/${deleting.id}?version=${deleting.version}`);
                    setSeries((list) => list.filter((x) => x.id !== deleting.id));
                    toast.success(t('events.deleted'));
                  } catch (e) {
                    toast.error(errorText(e));
                  }
                  setDeleting(null);
                }}
              >
                <Trash2 aria-hidden />
                {t('events.delete')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

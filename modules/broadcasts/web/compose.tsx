'use client';
import { useState, type ReactElement, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ChevronRight,
  Eye,
  FlaskConical,
  History as HistoryIcon,
  PenLine,
  Plus,
  Users,
} from 'lucide-react';
import {
  Badge,
  BrandStyle,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  Field,
  FieldGrid,
  FieldLabel,
  InfoTip,
  Input,
  Ltr,
  PageColumns,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTrigger,
  Stage,
  Textarea,
  ViewTabs,
  art,
  cn,
  directionFor,
  toast,
  type Column,
} from '@platform/ui';
import { newId } from '../../../platform/http/browser-id';
import { api } from '../../../platform/http/client';
import { origin, call } from '../../../platform/http/browser';

type Option = { value: string; label: string };

/** A recipient group: open it to change its name or members; saving a name that exists replaces its members. */
function GroupDialog({
  trigger,
  initial,
}: {
  trigger: ReactElement;
  initial?: { name: string; emails: string[] };
}) {
  const t = useTranslations('broadcasts'),
    router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initial?.name ?? ''),
    [addresses, setAddresses] = useState(initial?.emails.join('\n') ?? ''),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName(initial?.name ?? '');
          setAddresses(initial?.emails.join('\n') ?? '');
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <form
          className="flex flex-col gap-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const emails = addresses
                .split(/[,;\s]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              const r = await call(
                api(origin()).api.admin.broadcasts.groups.$put({ json: { name, emails } }),
              );
              if (!r.ok) {
                toast.error(t('groupError'));
                return;
              }
              toast.success(t('groupSaved'));
              setOpen(false);
              router.refresh();
            } finally {
              setBusy(false);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{initial ? initial.name : t('newGroup')}</DialogTitle>
            <DialogDescription>{t('groupText')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <Field>
              <FieldLabel>{t('groupName')}</FieldLabel>
              <Input
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <span className="flex items-center gap-1">
                <FieldLabel>{t('groupMembers')}</FieldLabel>
                <InfoTip about={t('groupMembers')}>{t('groupHelp')}</InfoTip>
              </span>
              <Textarea
                required
                rows={7}
                dir="ltr"
                className="text-start rtl:text-end"
                placeholder={'dana@example.com\nomer@example.com'}
                value={addresses}
                onChange={(e) => setAddresses(e.target.value)}
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button disabled={busy} type="submit" variant="primary" size="lg">
              {t('groupSave')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The groups made for broadcasts, each opening for an edit, and how many learners have opted out. */
export function RecipientGroups({
  groups,
  unsubscribed,
}: {
  groups: { id: string; name: string; emails: string[] }[];
  unsubscribed: number;
}) {
  const t = useTranslations('broadcasts');
  return (
    <Panel
      flush
      icon={<Users />}
      title={t('groupTitle')}
      count={groups.length}
      info={t('groupInfo')}
      footer={
        <>
          <p className="me-auto text-sm text-fg-3">
            {t('unsubscribedCount', { count: unsubscribed })}
          </p>
          <GroupDialog
            trigger={
              <Button variant="secondary" size="sm">
                <Plus aria-hidden />
                {t('newGroup')}
              </Button>
            }
          />
        </>
      }
    >
      {groups.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {groups.map((g) => (
            <li key={g.id}>
              <GroupDialog
                initial={g}
                trigger={
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-5 py-3 text-start outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-2 [&_svg]:size-4"
                    >
                      <Users />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium text-fg">{g.name}</span>
                      <span className="truncate text-sm text-fg-3">
                        {t('members', { count: g.emails.length })}
                      </span>
                    </span>
                  </button>
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          size="sm"
          icon={<Users />}
          title={t('groupsEmpty')}
          description={t('groupsEmptyText')}
        />
      )}
    </Panel>
  );
}

type Sent = {
  id: string;
  subject: string;
  audience: string;
  locale: string;
  startsAt: string;
  counts: { pending: number; failed: number; skipped: number; sent: number };
};
const state = (b: Sent, now: number) =>
  new Date(b.startsAt).getTime() > now
    ? ('scheduled' as const)
    : b.counts.pending
      ? ('sending' as const)
      : b.counts.failed && !b.counts.sent
        ? ('failed' as const)
        : ('sent' as const);
const tone = { scheduled: 'info', sending: 'warning', failed: 'danger', sent: 'success' } as const;

/** Every broadcast, newest first: what, to whom, when, and how its delivery went. */
export function History({
  locale,
  items,
  audiences,
  view,
}: {
  locale: string;
  items: Sent[];
  audiences: Option[];
  view: 'all' | 'scheduled' | 'sent';
}) {
  const t = useTranslations('broadcasts');
  const [now] = useState(() => Date.now());
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const label = Object.fromEntries(audiences.map((a) => [a.value, a.label]));
  const scheduled = items.filter((b) => state(b, now) === 'scheduled');
  const rows =
    view === 'all'
      ? items
      : view === 'scheduled'
        ? scheduled
        : items.filter((b) => state(b, now) !== 'scheduled');
  const num = (n: number, urgent?: boolean) => (
    <span className={cn('num', urgent && n > 0 && 'font-semibold text-danger')}>{n}</span>
  );
  const columns: Column<Sent>[] = [
    {
      key: 'subject',
      header: t('columns.subject'),
      primary: true,
      cell: (b) => (
        <span className="flex min-w-0 flex-col">
          <h3 className="truncate font-medium text-fg">{b.subject}</h3>
          <span className="truncate text-sm font-normal text-fg-3">
            {label[b.audience] ?? t('removedAudience')} ·{' '}
            <span className="num">{when.format(new Date(b.startsAt))}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'state',
      header: t('columns.state'),
      align: 'center',
      cell: (b) => {
        const s = state(b, now);
        return (
          <Badge tone={tone[s]} dot>
            {t('states.' + s)}
          </Badge>
        );
      },
    },
    { key: 'sent', header: t('columns.sent'), align: 'center', cell: (b) => num(b.counts.sent) },
    {
      key: 'waiting',
      header: t('columns.waiting'),
      align: 'center',
      cell: (b) => num(b.counts.pending),
    },
    {
      key: 'failed',
      header: t('columns.failed'),
      align: 'center',
      cell: (b) => num(b.counts.failed, true),
    },
    {
      key: 'skipped',
      header: t('columns.skipped'),
      align: 'center',
      hideWhenStacked: true,
      cell: (b) => num(b.counts.skipped),
    },
  ];
  return (
    <Panel
      flush
      icon={<HistoryIcon />}
      title={t('history')}
      count={items.length}
      info={t('historyInfo')}
      toolbar={
        items.length ? (
          <ViewTabs
            label={t('viewsLabel')}
            items={(['all', 'scheduled', 'sent'] as const).map((v) => ({
              label: t('views.' + v),
              count:
                v === 'all'
                  ? items.length
                  : v === 'scheduled'
                    ? scheduled.length
                    : items.length - scheduled.length,
              href: v === 'all' ? '?' : '?view=' + v,
              current: view === v,
            }))}
          />
        ) : undefined
      }
    >
      {items.length ? (
        <DataTable
          caption={t('history')}
          columns={columns}
          rows={rows}
          rowKey={(b) => b.id}
          empty={<EmptyState size="sm" title={t('emptyView')} />}
        />
      ) : (
        <EmptyState
          art={art.sprout}
          title={t('emptyTitle')}
          description={t('empty')}
          className="py-12"
        />
      )}
    </Panel>
  );
}

/** The email as a learner will get it, from the school, in the chosen language. */
function EmailPreview({
  school,
  color,
  from,
  to,
  subject,
  body,
  lang,
}: {
  school: string;
  color: string;
  from: string | null;
  to: string;
  subject: string;
  body: string;
  lang: string;
}) {
  const t = useTranslations('broadcasts');
  const mail = (id: string) => (
    <>
      {/* The learner's email, in the school's colour; nothing in it can be pressed. */}
      <BrandStyle color={color} scope={'#' + id} />
      <div
        id={id}
        aria-hidden
        inert
        className="pointer-events-none flex w-full flex-col overflow-clip rounded-lg bg-surface shadow-card select-none"
      >
        <div className="flex flex-col gap-1.5 border-b border-line bg-surface-2 px-5 py-3.5 text-sm">
          <span className="flex min-w-0 gap-2">
            <span className="w-12 shrink-0 text-fg-3">{t('from')}</span>
            <span className="min-w-0 truncate text-fg">
              <span className="font-medium">{school}</span>
              {from ? (
                <span className="text-fg-3">
                  {' '}
                  <Ltr>&lt;{from}&gt;</Ltr>
                </span>
              ) : null}
            </span>
          </span>
          <span className="flex min-w-0 gap-2">
            <span className="w-12 shrink-0 text-fg-3">{t('to')}</span>
            <span className="min-w-0 truncate text-fg">{to}</span>
          </span>
          <span
            className={cn(
              'mt-1 truncate text-base font-semibold',
              subject ? 'text-fg' : 'text-fg-3',
            )}
          >
            {subject || t('subjectPlaceholder')}
          </span>
        </div>
        <div
          lang={lang}
          dir={directionFor(lang)}
          className="flex flex-col gap-4 px-6 py-6 text-start"
        >
          <span className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full bg-brand text-xs font-semibold text-on-brand">
              {school.slice(0, 1).toUpperCase()}
            </span>
            <span className="text-sm font-semibold text-fg">{school}</span>
          </span>
          <span
            className={cn(
              'text-xl font-semibold leading-tight text-balance',
              subject ? 'text-fg' : 'text-fg-3',
            )}
          >
            {subject || t('subjectPlaceholder')}
          </span>
          <span
            className={cn(
              'min-h-24 text-base leading-relaxed whitespace-pre-line',
              body ? 'text-fg-2' : 'text-fg-3',
            )}
          >
            {body || t('bodyPlaceholder')}
          </span>
          <span className="border-t border-line pt-4 text-sm text-brand-text underline underline-offset-4">
            {t('unsubscribe')}
          </span>
        </div>
      </div>
    </>
  );
  return (
    <>
      <Stage label={t('previewLabel')} className="w-full max-sm:hidden">
        {mail('email-preview')}
      </Stage>
      {/* On a phone the preview is one small card that opens the email in a sheet. */}
      <Sheet>
        <SheetTrigger
          render={
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-lg bg-surface px-4 py-3 text-start shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
            />
          }
        >
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-2 [&_svg]:size-4"
          >
            <Eye />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium text-fg">{t('previewLabel')}</span>
            <span className={cn('text-sm wrap-break-word', subject ? 'text-fg-2' : 'text-fg-3')}>
              {subject || t('subjectPlaceholder')}
            </span>
          </span>
          <ChevronRight aria-hidden className="icon-dir size-4 shrink-0 text-fg-3" />
        </SheetTrigger>
        <SheetContent side="bottom" title={t('previewLabel')}>
          {mail('email-preview-phone')}
        </SheetContent>
      </Sheet>
    </>
  );
}

const NOW = 'now';
const pad = (n: number) => String(n).padStart(2, '0');
const dayValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * When the broadcast goes out: right away, or a day in the next two months and a half-hour time,
 * both in this browser's time zone. The app's own menus, not the browser's date box.
 */
function SendTime({
  locale,
  day,
  setDay,
  time,
  setTime,
}: {
  locale: string;
  day: string;
  setDay: (day: string) => void;
  time: string;
  setTime: (time: string) => void;
}) {
  const t = useTranslations('broadcasts');
  const [now] = useState(() => new Date());
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const clock = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
  const days: Option[] = [{ value: NOW, label: t('now') }];
  for (let i = 0; i < 60; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    days.push({
      value: dayValue(d),
      label: i === 0 ? t('today') : i === 1 ? t('tomorrow') : weekday.format(d),
    });
  }
  const today = day === dayValue(now);
  const times: Option[] = [];
  for (let m = 0; m < 24 * 60; m += 30) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, m);
    if (today && at.getTime() <= now.getTime()) continue;
    times.push({ value: `${pad(at.getHours())}:${pad(at.getMinutes())}`, label: clock.format(at) });
  }
  const pickDay = (value: string) => {
    setDay(value);
    // Today's chosen time may have passed: move to the next half hour that has not.
    if (value === dayValue(now) && !times.some((o) => o.value === time)) {
      const next = new Date(now.getTime() + 30 * 60_000);
      next.setMinutes(next.getMinutes() < 30 ? 30 : 60, 0, 0);
      setTime(`${pad(next.getHours())}:${pad(next.getMinutes())}`);
    }
  };
  const menu = (value: string, items: Option[], set: (v: string) => void, label?: string) => (
    <Select value={value} items={items} onValueChange={(v) => v && set(String(v))}>
      <SelectTrigger aria-label={label} className="num">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <>
      <Field>
        <span className="flex items-center gap-1">
          <FieldLabel>{t('schedule')}</FieldLabel>
          <InfoTip about={t('schedule')}>{t('scheduleInfo')}</InfoTip>
        </span>
        {menu(day, days, pickDay)}
      </Field>
      {day === NOW ? null : (
        <Field>
          <FieldLabel>{t('time')}</FieldLabel>
          {menu(time, times, setTime)}
        </Field>
      )}
    </>
  );
}

export function Compose({
  locale,
  languages,
  audiences,
  school,
  color,
  from,
  aside,
}: {
  locale: string;
  languages: string[];
  audiences: Option[];
  school: string;
  /** The school's brand colour, for the preview. */
  color: string;
  from: string | null;
  /** What stands under the preview in the side column (the recipient groups). */
  aside?: ReactNode;
}) {
  const t = useTranslations('broadcasts'),
    router = useRouter();
  const [lang, setLang] = useState(locale),
    [audience, setAudience] = useState('all'),
    [subject, setSubject] = useState(''),
    [body, setBody] = useState(''),
    [day, setDay] = useState(NOW),
    [time, setTime] = useState('09:00');
  const when = day === NOW ? '' : `${day}T${time}`;
  const [busy, setBusy] = useState(false),
    [request, setRequest] = useState<string | null>(null);
  const locales = languages.map((l) => ({
    value: l,
    label: new Intl.DisplayNames([locale], { type: 'language' }).of(l) ?? l,
  }));
  async function send(test: boolean) {
    setBusy(true);
    try {
      const id = request ?? newId();
      setRequest(id);
      const result = await call(
        api(origin()).api.admin.broadcasts.send.$post({
          json: {
            id,
            subject,
            body,
            audience,
            locale: lang,
            test,
            startsAt: when ? new Date(when).toISOString() : null,
          },
        }),
      );
      if (result.ok) {
        toast.success(t(test ? 'tested' : 'queued'));
        if (!test) {
          setSubject('');
          setBody('');
          setDay(NOW);
          setRequest(null);
          router.refresh();
        }
      } else toast.error(t('failure'));
    } finally {
      setBusy(false);
    }
  }
  const ready = Boolean(subject.trim() && body.trim());
  return (
    <PageColumns
      wide
      asideLabel={t('previewLabel')}
      aside={
        <>
          <EmailPreview
            school={school}
            color={color}
            from={from}
            to={audiences.find((a) => a.value === audience)?.label ?? ''}
            subject={subject}
            body={body}
            lang={lang}
          />
          {aside}
        </>
      }
    >
      <Panel
        icon={<PenLine />}
        title={t('compose')}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => send(true)}
              disabled={busy || !ready}
              className="max-sm:w-full"
            >
              <FlaskConical aria-hidden />
              {t('test')}
            </Button>
            <Button
              variant="primary"
              art={art.email}
              onClick={() => send(false)}
              disabled={busy || !ready}
              className="max-sm:w-full"
            >
              {t(when ? 'later' : 'send')}
            </Button>
          </>
        }
      >
        <fieldset className="contents" disabled={busy}>
          <FieldGrid>
            {[
              { key: 'audience', options: audiences, value: audience, set: setAudience },
              { key: 'language', options: locales, value: lang, set: setLang },
            ].map((f) => (
              <Field key={f.key}>
                <FieldLabel>{t(f.key)}</FieldLabel>
                <Select value={f.value} items={f.options} onValueChange={(v) => v && f.set(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {f.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ))}
            <Field className="sm:col-span-2">
              <FieldLabel>{t('subject')}</FieldLabel>
              <Input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel>{t('body')}</FieldLabel>
              <Textarea
                value={body}
                rows={9}
                maxLength={40000}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
            <SendTime locale={locale} day={day} setDay={setDay} time={time} setTime={setTime} />
          </FieldGrid>
        </fieldset>
      </Panel>
    </PageColumns>
  );
}

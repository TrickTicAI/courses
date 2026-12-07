'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Bell, BookOpen, ChartPie, Check, GraduationCap, History, Megaphone, Plus, Users, UsersRound } from 'lucide-react';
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
  EmptyState,
  Field,
  FieldLabel,
  FindPill,
  Ltr,
  PageBar,
  PageBody,
  PageColumns,
  Panel,
  Progress,
  ProgressRing,
  Radio,
  RadioCard,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tab,
  Tabs,
  TabsList,
  Textarea,
  art,
  cn,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import type { SentAnnouncement } from '../../server/owner-summary';
import { call, newId, useErrorText } from '../lib/client';
import { EventTime } from '../parts/time';
import { LOCALES } from './curriculum-store';

type Person = { id: string; name: string; email: string };
type Audience = 'everyone' | 'course' | 'person' | 'group';
const MAX = 200;

export function AnnouncementForm({
  locale,
  courses,
  groups,
  sent,
  reach,
}: {
  locale: Locale;
  groups: { id: string; name: string }[];
  courses: { id: string; title: string }[];
  sent: SentAnnouncement[];
  reach: { accounts: number; learners: number };
}) {
  const t = useTranslations('courses.admin');
  const tg = useTranslations('learning');
  const errorText = useErrorText();
  const router = useRouter();
  const [titles, setTitles] = React.useState<Partial<Record<Locale, string>>>({});
  const [lang, setLang] = React.useState<Locale>(locale);
  const [audience, setAudience] = React.useState<Audience>('everyone');
  const [groupId, setGroupId] = React.useState(groups[0]?.id ?? '');
  const [courseId, setCourseId] = React.useState(courses[0]?.id ?? '');
  const [query, setQuery] = React.useState('');
  const [people, setPeople] = React.useState<Person[]>([]);
  const [person, setPerson] = React.useState('');
  const [problem, setProblem] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const requestId = React.useRef(newId());
  const number = new Intl.NumberFormat(locale);

  React.useEffect(() => {
    if (audience !== 'person' || !query.trim()) return setPeople([]);
    const timer = window.setTimeout(() => {
      call<Person[]>('GET', `/api/admin/courses/people?q=${encodeURIComponent(query.trim())}`).then(setPeople, () => setPeople([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, audience]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const clean = Object.fromEntries(LOCALES.flatMap((l) => (titles[l]?.trim() ? [[l, titles[l]!.trim()]] : [])));
    if (!Object.keys(clean).length) return setProblem(t('announcements.needsText'));
    if ((audience === 'course' && !courseId) || (audience === 'person' && !person)) return setProblem(t('announcements.needsTarget'));
    setProblem(null);
    setPending(true);
    try {
      const result = await call<{ recipients: number }>('POST', `/api/admin/courses/announcements?locale=${locale}`, {
        id: requestId.current,
        titles: clean,
        ...(audience === 'course' ? { courseId } : {}),
        ...(audience === 'group' ? { groupId } : {}),
        ...(audience === 'person' ? { userId: person } : {}),
      });
      toast.success(t('announcements.sent', { count: result.recipients }));
      requestId.current = newId();
      setTitles({});
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setPending(false);
    }
  }

  const text = titles[lang] ?? '';
  const written = LOCALES.filter((l) => titles[l]?.trim());
  const shown = text.trim() ? { text, lang } : written[0] ? { text: titles[written[0]]!, lang: written[0] } : null;
  const target =
    audience === 'course'
      ? courses.find((c) => c.id === courseId)?.title
      : audience === 'group'
        ? groups.find((g) => g.id === groupId)?.name
        : audience === 'person'
          ? people.find((p) => p.id === person)?.name
          : t('announcements.everyone');

  const pickers =
    audience === 'course' ? (
      <Field className="sm:max-w-md">
        <FieldLabel>{t('announcements.chooseCourse')}</FieldLabel>
        <Select items={courses.map((c) => ({ value: c.id, label: c.title }))} value={courseId} onValueChange={(v) => setCourseId(String(v ?? ''))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {courses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    ) : audience === 'group' ? (
      <Field className="sm:max-w-md">
        <FieldLabel>{tg('group')}</FieldLabel>
        <Select value={groupId} onValueChange={(v) => setGroupId(String(v))} items={groups.map((g) => ({ label: g.name, value: g.id }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {groups.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    ) : audience === 'person' ? (
      <div className="flex flex-col gap-3">
        <FindPill label={t('announcements.findPerson')} value={query} onValueChange={setQuery} />
        {query.trim() ? (
          people.length ? (
            <RadioGroup value={person} onValueChange={(v) => setPerson(String(v))} aria-label={t('announcements.person')} className="grid gap-2 sm:grid-cols-2">
              {people.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-3 rounded-md border border-line px-3 py-2 text-base text-fg has-data-checked:border-brand has-data-checked:bg-brand-soft"
                >
                  <Radio value={p.id} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{p.name}</span>
                    <Ltr className="truncate text-sm text-fg-3">{p.email}</Ltr>
                  </span>
                </label>
              ))}
            </RadioGroup>
          ) : (
            <p className="text-sm text-fg-3">{t('announcements.noPeople')}</p>
          )
        ) : null}
      </div>
    ) : null;
  const choice = (value: Audience, title: string, text: string, disabled?: boolean) => (
    <RadioCard
      value={value}
      disabled={disabled}
      title={title}
      description={<span className="max-sm:hidden">{text}</span>}
      className="py-3 max-sm:items-center"
    />
  );

  // On a phone the button says just "New" so it shares the title's line, as on Courses and Groups.
  const newButton = (
    <Button variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Plus aria-hidden />
      <span className="max-sm:hidden">{t('announcements.new')}</span>
      {/* Screen readers and voice control get the full name; the eye sees the short one. */}
      <span aria-hidden className="sm:hidden">
        {t('announcements.newShort')}
      </span>
      <span className="sr-only sm:hidden">{t('announcements.new')}</span>
    </Button>
  );

  // The side column: how the last notices did, and who a new one can reach.
  const sentTo = sent.reduce((sum, a) => sum + a.recipients, 0);
  const readBy = sent.reduce((sum, a) => sum + a.read, 0);
  const readRate = sentTo ? Math.round((readBy / sentTo) * 100) : 0;
  const reachRow = (icon: React.ReactNode, label: string, value: number) => (
    <li className="flex items-center gap-3 py-2.5">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg-2 [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-base text-fg">{label}</span>
      <span className="num text-base font-semibold text-fg">{number.format(value)}</span>
    </li>
  );
  const aside = (
    <>
      <Panel icon={<ChartPie />} title={t('announcements.reach.title')}>
        <div className="flex items-center gap-4">
          <ProgressRing value={readRate} label={t('announcements.reach.readRateLabel', { percent: readRate })} size={64} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-medium text-fg">{t('announcements.reach.readRate')}</span>
            <span className="num text-sm text-fg-3">
              {t('announcements.readOf', { read: number.format(readBy), total: number.format(sentTo) })}
            </span>
          </span>
        </div>
        <p className="flex items-center justify-between gap-3 border-t border-line pt-4 text-base">
          <span className="text-fg-3">{t('announcements.reach.lastSent')}</span>
          <EventTime start={sent[0]?.sentAt ?? ''} locale={locale} dateOnly className="text-fg whitespace-nowrap" />
        </p>
      </Panel>
      <Panel art={art.people} title={t('announcements.reach.who')} info={t('announcements.reach.whoInfo')}>
        <ul className="-my-2.5 divide-y divide-line">
          {reachRow(<Users />, t('announcements.reach.accounts'), reach.accounts)}
          {reachRow(<GraduationCap />, t('announcements.reach.learners'), reach.learners)}
          {reachRow(<BookOpen />, t('announcements.reach.courses'), courses.length)}
          {reachRow(<UsersRound />, t('announcements.reach.groups'), groups.length)}
        </ul>
      </Panel>
    </>
  );

  return (
    <>
      <PageBar title={t('announcements.title')} info={t('announcements.text')} actions={sent.length ? newButton : undefined} />
      <PageBody>
        {/* Writing one opens a window (a bottom sheet on a phone): who gets it, the message beside how it looks, then send. */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent size="lg">
            <form onSubmit={send} className="flex flex-col gap-5">
              <DialogHeader>
                <DialogTitle>{t('announcements.new')}</DialogTitle>
                <DialogDescription>{t('announcements.text')}</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <div className="flex flex-col gap-3">
                  <p id="send-to" className="flex items-center gap-2 text-sm font-medium text-fg">
                    <Users aria-hidden className="size-4 text-fg-3" />
                    {t('announcements.audience')}
                  </p>
                  <RadioGroup
                    value={audience}
                    onValueChange={(v) => setAudience(v as Audience)}
                    aria-labelledby="send-to"
                    className={cn('grid grid-cols-2 gap-2', groups.length ? 'md:grid-cols-4' : 'md:grid-cols-3')}
                  >
                    {choice('everyone', t('announcements.everyone'), t('announcements.everyoneText'))}
                    {choice('course', t('announcements.course'), t('announcements.courseText'), !courses.length)}
                    {groups.length ? choice('group', tg('group'), t('announcements.groupText')) : null}
                    {choice('person', t('announcements.person'), t('announcements.personText'))}
                  </RadioGroup>
                  {pickers}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-3 border-t border-line pt-5 md:grid-cols-2">
                  <Tabs value={lang} onValueChange={(v) => setLang(v as Locale)} className="min-w-0 md:col-span-2">
                    <TabsList aria-label={t('language')}>
                      {LOCALES.map((l) => (
                        <Tab key={l} value={l}>
                          {t(`languages.${l}`)}
                          {titles[l]?.trim() ? <Check aria-label={t('announcements.written')} className="text-success" /> : null}
                        </Tab>
                      ))}
                    </TabsList>
                  </Tabs>
                  <Field className="min-w-0">
                    <FieldLabel className="flex w-full items-baseline justify-between gap-3">
                      <span>
                        {t('announcements.message')} · {t(`languages.${lang}`)}
                      </span>
                      <span className="num text-xs font-normal text-fg-3">{t('announcements.length', { count: text.length, max: MAX })}</span>
                    </FieldLabel>
                    <Textarea
                      rows={3}
                      value={text}
                      onChange={(e) => setTitles((x) => ({ ...x, [lang]: e.target.value.replace(/\n/g, ' ') }))}
                      maxLength={MAX}
                      dir={direction(lang)}
                      lang={lang}
                      placeholder={t('announcements.placeholder')}
                    />
                  </Field>
                  <div className="flex min-w-0 flex-col gap-2">
                    <p className="text-sm font-medium text-fg">{t('announcements.preview')}</p>
                    <div className="flex flex-1 items-center justify-center rounded-lg bg-canvas p-4">
                      <div className="flex w-full max-w-sm items-start gap-3 rounded-lg border border-line bg-raised p-3 shadow-card">
                        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-on-brand-soft [&_svg]:size-4">
                          <Bell />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span lang={shown?.lang} dir={shown ? direction(shown.lang) : undefined} className={shown ? 'text-base text-fg' : 'text-base text-fg-3'}>
                            {shown?.text || t('announcements.placeholder')}
                          </span>
                          <span className="text-sm text-fg-3">{t('announcements.now')}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </DialogBody>
              <DialogFooter>
                {problem ? (
                  <p role="alert" className="text-center text-sm text-danger">
                    {problem}
                  </p>
                ) : target && audience !== 'everyone' ? (
                  <p className="min-w-0 truncate text-center text-sm text-fg-3">{t('announcements.goesTo', { audience: target })}</p>
                ) : null}
                <Button type="submit" variant="primary" disabled={pending}>
                  {t('announcements.send')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <PageColumns aside={sent.length ? aside : null} asideLabel={t('announcements.reach.title')}>
          <Panel flush icon={<History />} title={t('announcements.history')} count={number.format(sent.length)}>
            {sent.length ? (
              // The rows follow the list's own width, not the window's: beside the side column on a
              // small computer the list is as narrow as a phone, and the message keeps a full line.
              <ul aria-label={t('announcements.history')} className="@container divide-y divide-line">
                {sent.map((a) => {
                  const rate = a.recipients ? a.read / a.recipients : 0;
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 @xl:flex-nowrap @md:px-5">
                      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-info-soft text-info [&_svg]:size-4 @max-md:hidden">
                        <Megaphone />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5 @max-xl:basis-full">
                        <span className="line-clamp-2 font-medium text-fg">
                          <bdi>{a.title}</bdi>
                        </span>
                        <span className="text-sm text-fg-3">
                          <EventTime start={a.sentAt} locale={locale} className="whitespace-nowrap" />
                          {' · '}
                          {a.languages.map((l) => t(`languages.${l}`)).join(' · ')}
                        </span>
                      </span>
                      {/* Who got it, then how many of them read it. */}
                      <Badge tone="info" className="num">
                        <Users aria-hidden />
                        {t('announcements.recipients', { count: a.recipients })}
                      </Badge>
                      <Progress
                        value={Math.round(rate * 100)}
                        size="sm"
                        tone="success"
                        aria-label={t('announcements.columns.read')}
                        className="w-36 shrink-0 @max-xl:flex-1"
                        label={
                          <span className="num text-sm font-normal whitespace-nowrap text-fg-3">
                            {a.read ? t('announcements.readOf', { read: number.format(a.read), total: number.format(a.recipients) }) : t('announcements.noReads')}
                          </span>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState art={art.sprout} title={t('announcements.historyEmpty')} description={t('announcements.historyEmptyText')} action={newButton} />
            )}
          </Panel>
        </PageColumns>
      </PageBody>
    </>
  );
}

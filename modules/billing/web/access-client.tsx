'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CalendarClock, CalendarPlus, Ellipsis, UserX } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Cover,
  DataTable,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FindPill,
  InfoTip,
  PageBar,
  PageBody,
  Panel,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  FieldError,
  FieldLabel,
  Form,
  Input,
  Ltr,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  art,
  toast,
  type Column,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { count, errorCode, errorText, type Locale } from './format';
import { LocalTime } from './local-time';

type Grant = {
  courseId: string;
  title: string;
  userId: string;
  name: string;
  email: string;
  expiresAt: string | null;
};

export function AccessManager({
  locale,
  courses,
  grants,
}: {
  locale: Locale;
  courses: { id: string; title: string; cover: string | null }[];
  grants: Grant[];
}) {
  const t = useTranslations('billing.access');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const [courseId, setCourseId] = useState<string | null>(null);
  const [error, setError] = useState<{ field: 'email' | 'course' | 'expires'; text: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [revoking, setRevoking] = useState<Grant | null>(null);
  const [granting, setGranting] = useState(false);
  // "Extend" opens the grant window with the person and course already filled in.
  const [preset, setPreset] = useState<{ email: string; courseId: string } | null>(null);
  const client = () => api(window.location.origin).api.admin.billing.access;

  function notify(result: { changed: boolean; notification: string }, grant: boolean) {
    if (!result.changed) return toast.info(t('unchanged'));
    const key =
      result.notification === 'queued'
        ? grant
          ? 'granted'
          : 'revoked'
        : grant
          ? 'grantedNoMail'
          : 'revokedNoMail';
    toast.success(t(key));
  }
  async function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!courseId) return setError({ field: 'course', text: t('chooseCourse') });
    const day = String(data.get('expires') ?? '');
    let expiresAt: string | null = null;
    if (day) {
      const end = new Date(day + 'T00:00:00');
      end.setDate(end.getDate() + 1);
      expiresAt = end.toISOString();
    }
    setPending(true);
    setError(null);
    try {
      const response = await client().grant.$post({
        json: { courseId, email: String(data.get('email')).trim(), locale, expiresAt },
      });
      if (!response.ok) {
        const code = await errorCode(response);
        const field = code === 'expiry_in_past' ? 'expires' : code === 'course_not_found' ? 'course' : 'email';
        return setError({ field, text: errorText(errors, code) });
      }
      notify(await response.json(), true);
      form.reset();
      setCourseId(null);
      setPreset(null);
      setGranting(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  async function revoke() {
    if (!revoking) return;
    setPending(true);
    try {
      const response = await client().revoke.$post({
        json: { courseId: revoking.courseId, email: revoking.email, locale },
      });
      if (!response.ok) return toast.error(errorText(errors, await errorCode(response)));
      notify(await response.json(), false);
      setRevoking(null);
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  const [query, setQuery] = useState('');
  const now = Date.now();
  const soon = (g: Grant) => !!g.expiresAt && Date.parse(g.expiresAt) - now < 14 * 86400000;
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? grants.filter((g) => [g.name, g.email, g.title].some((v) => v.toLowerCase().includes(needle)))
    : grants;
  const ends = (g: Grant) =>
    g.expiresAt ? (
      // Access runs to the end of the chosen day; show that day, not the next midnight.
      <LocalTime value={new Date(Date.parse(g.expiresAt) - 1).toISOString()} locale={locale} time={false} />
    ) : (
      t('never')
    );
  const menu = (g: Grant) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="plain" size="icon-sm" aria-label={t('actionsFor', { email: g.email, course: g.title })} />}
      >
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => extend(g)}>
          <CalendarPlus aria-hidden />
          {t('extend')}
        </DropdownMenuItem>
        <DropdownMenuItem variant="danger" onClick={() => setRevoking(g)}>
          <UserX aria-hidden />
          {t('revoke')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  function extend(g: Grant) {
    setPreset({ email: g.email, courseId: g.courseId });
    setCourseId(g.courseId);
    setError(null);
    setGranting(true);
  }
  const person = (g: Grant, phoneEnds: boolean) => (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={g.name || g.email} size="sm" decorative className="@max-[40rem]:hidden" />
      <div className="flex min-w-0 flex-col">
        <span className="break-words">{g.name}</span>
        <span className="text-sm break-words font-normal text-fg-3">
          <Ltr>{g.email}</Ltr>
        </span>
        {phoneEnds ? (
          <span className="mt-1 flex items-center gap-2 text-sm font-normal text-fg-2 @min-[40rem]:hidden">
            <span>
              {t('ends')}: {ends(g)}
            </span>
            {soon(g) ? (
              <Badge tone="warning" dot>
                {t('endsSoon')}
              </Badge>
            ) : null}
          </span>
        ) : null}
      </div>
    </div>
  );
  const columns: Column<Grant>[] = [
    { key: 'learner', header: t('learner'), primary: true, cell: (g) => person(g, true) },
    {
      key: 'ends',
      header: t('ends'),
      align: 'center',
      hideWhenStacked: true,
      // One width in every course's table, so the dates line up from one course to the next.
      className: 'w-72',
      cell: (g) =>
        g.expiresAt ? (
          <span className="inline-flex items-center gap-2 whitespace-nowrap text-fg">
            {ends(g)}
            {soon(g) ? (
              <Badge tone="warning" dot>
                {t('endsSoon')}
              </Badge>
            ) : null}
          </span>
        ) : (
          <Badge tone="neutral">{t('never')}</Badge>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('actions')}</span>,
      actions: true,
      cell: menu,
    },
  ];
  // The courses with access given by hand, each with its people; the course whose access ends first leads.
  const firstEnd = (list: Grant[]) => Math.min(...list.map((g) => (g.expiresAt ? Date.parse(g.expiresAt) : Infinity)));
  const groups = courses
    .map((course) => ({
      course,
      people: shown
        .filter((g) => g.courseId === course.id)
        .sort((a, b) => (a.expiresAt ? Date.parse(a.expiresAt) : Infinity) - (b.expiresAt ? Date.parse(b.expiresAt) : Infinity)),
    }))
    .filter((group) => group.people.length)
    .sort((a, b) => firstEnd(a.people) - firstEnd(b.people) || a.course.title.localeCompare(b.course.title));
  const ending = shown.filter(soon);
  const grantDialog = (
    <Dialog
      open={granting}
      onOpenChange={(next) => {
        setGranting(next);
        setError(null);
        if (!next) {
          setPreset(null);
          setCourseId(null);
        }
      }}
    >
      <DialogTrigger render={<Button variant="primary" />}>{t('grant')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{preset ? t('extendTitle') : t('grantTitle')}</DialogTitle>
          <DialogDescription>{t('grantText')}</DialogDescription>
        </DialogHeader>
        <Form onSubmit={grant} aria-label={t('grantTitle')} className="gap-5">
          <DialogBody>
            <Field invalid={error?.field === 'email'}>
              <FieldLabel>{t('email')}</FieldLabel>
              <Input name="email" type="email" required autoComplete="off" dir="ltr" defaultValue={preset?.email} />
              {error?.field === 'email' ? <FieldError match>{error.text}</FieldError> : null}
            </Field>
            <Field invalid={error?.field === 'course'}>
              <FieldLabel>{t('course')}</FieldLabel>
              <Select
                value={courseId}
                onValueChange={(value) => setCourseId(value ? String(value) : null)}
                items={courses.map((c) => ({ label: c.title, value: c.id }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('chooseCourse')} />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {error?.field === 'course' ? <FieldError match>{error.text}</FieldError> : null}
            </Field>
            <Field invalid={error?.field === 'expires'}>
              <span className="flex min-h-6 items-center gap-1">
                <FieldLabel optional={t('optional')}>{t('expires')}</FieldLabel>
                <InfoTip about={t('expires')}>{t('expiresHint')}</InfoTip>
              </span>
              <Input name="expires" type="date" className="sm:max-w-48" />
              {error?.field === 'expires' ? <FieldError match>{error.text}</FieldError> : null}
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" variant="primary" size="lg" disabled={pending}>
              {t('grant')}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
  return (
    <>
      <PageBar
        title={t('title')}
        info={t('meta')}
        meta={
          grants.length
            ? t('summary', { people: new Set(grants.map((g) => g.userId)).size, courses: new Set(grants.map((g) => g.courseId)).size })
            : undefined
        }
        actions={grantDialog}
      />
      <PageBody>
        {grants.length ? (
          <>
            <FindPill label={t('search')} value={query} onValueChange={setQuery} className="sm:[&>div]:max-w-90" />
            {ending.length ? (
              // Access about to end comes first, each with its one action: extend it.
              <section
                aria-labelledby="access-ending"
                className="flex flex-col gap-3 rounded-lg bg-warning-soft px-5 py-4"
              >
                <h2 id="access-ending" className="flex items-center gap-2 text-md font-semibold text-warning">
                  <CalendarClock aria-hidden className="size-5" />
                  {t('endingTitle', { count: ending.length })}
                </h2>
                <ul className="flex flex-col gap-2">
                  {ending.map((g) => (
                    <li
                      key={g.userId + ':' + g.courseId}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-surface px-4 py-3 shadow-control"
                    >
                      <span className="flex min-w-0 flex-1 flex-col max-sm:basis-full">
                        <span className="font-medium break-words text-fg">
                          <bdi>{g.name}</bdi> · <bdi className="font-normal text-fg-2">{g.title}</bdi>
                        </span>
                        <span className="text-sm text-fg-3">
                          {t('ends')}: {ends(g)}
                        </span>
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => extend(g)} className="max-sm:mx-auto">
                        <CalendarPlus aria-hidden />
                        {t('extend')}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {groups.length ? (
              // One course under another at full width: courses hold very different numbers of people,
              // so side-by-side cards would leave the shorter one stretched and empty.
              <div className="flex flex-col gap-5">
                {groups.map(({ course, people }) => (
                  <Panel
                    key={course.id}
                    flush
                    title={
                      <span className="flex min-w-0 items-center gap-3">
                        <Cover src={course.cover ?? undefined} title={course.title} className="aspect-video h-9 w-16 max-h-none shrink-0 rounded-sm" />
                        <span className="min-w-0 break-words">{course.title}</span>
                      </span>
                    }
                    count={count(locale, people.length)}
                  >
                    <DataTable
                      caption={course.title}
                      columns={columns}
                      rows={people}
                      rowKey={(g) => g.userId + ':' + g.courseId}
                    />
                  </Panel>
                ))}
              </div>
            ) : (
              <Panel>
                <EmptyState size="sm" art={art.search} title={t('noMatch')} />
              </Panel>
            )}
          </>
        ) : (
          <Panel>
            <EmptyState
              art={art.sprout}
              title={t('empty')}
              description={t('emptyText')}
              action={
                <Button variant="secondary" onClick={() => setGranting(true)}>
                  {t('grant')}
                </Button>
              }
            />
          </Panel>
        )}
      </PageBody>

      <Dialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t('revokeTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>
              {revoking ? t('revokeText', { email: revoking.email, course: revoking.title }) : null}
            </DialogDescription>
          </DialogBody>
          <DialogFooter>
            <Button variant="danger" size="lg" onClick={revoke} disabled={pending}>
              {t('revokeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

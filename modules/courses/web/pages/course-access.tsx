'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, CircleCheck, Eye, ListChecks, LockKeyhole, MessageSquare, Video } from 'lucide-react';
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger, Alert, Badge, Button, Dialog, DialogContent, DialogHeader, DialogTrigger, LinkButton, Progress, Skeleton, UiLink, art, cn } from '@platform/ui';
import type { Locale } from '../../server/content';
import type { LibraryItem } from '../../server/views';
import { libraryAction } from '../../shared/library';

type State =
  | { kind: 'loading' | 'visitor' | 'error' }
  | { kind: 'learner'; mine: LibraryItem | null; done: Set<string> };
type Locks = Record<string, string | null>;
const Access = React.createContext<{ state: State; locks: Locks; retry: () => void } | null>(null);

/** Personalize the action and syllabus together after the public page renders. */
export function CourseAccessProvider({
  locale,
  courseId,
  children,
}: {
  locale: Locale;
  courseId: string;
  children: React.ReactNode;
}) {
  const [state, setState] = React.useState<State>({ kind: 'loading' });
  const [locks, setLocks] = React.useState<Locks>({});
  const [request, setRequest] = React.useState(0);
  React.useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/courses/mine/${courseId}?locale=${locale}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
        });
        const next: State =
          response.status === 401
            ? { kind: 'visitor' }
            : response.ok
              ? { kind: 'learner', mine: (await response.json()) as LibraryItem | null, done: new Set<string>() }
              : { kind: 'error' };
        // The access and its way in show at once; the ticks for finished lessons follow.
        if (!controller.signal.aborted) setState(next);
        if (next.kind === 'learner' && next.mine) {
          const progress = await fetch(`/api/courses/${courseId}/progress`, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
            .then((r) => (r.ok ? (r.json() as Promise<{ lessonId: string; completed: boolean }[]>) : []))
            .catch(() => []);
          if (!controller.signal.aborted) setState({ ...next, done: new Set(progress.filter((p) => p.completed).map((p) => p.lessonId)) });
        }
      } catch {
        if (!controller.signal.aborted) setState({ kind: 'error' });
      }
    }
    void load();
    void fetch(`/api/release-rules/${courseId}/outline`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return;
        const rows: { lessonId: string; opensAt: string | null }[] = await response.json();
        if (!controller.signal.aborted) setLocks(Object.fromEntries(rows.map((row) => [row.lessonId, row.opensAt])));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [courseId, locale, request]);
  const retry = () => {
    setState({ kind: 'loading' });
    setRequest((n) => n + 1);
  };
  return <Access.Provider value={{ state, retry, locks }}>{children}</Access.Provider>;
}

type Lesson = { id: string; title: string; preview: boolean; format: 'video' | 'reading' | 'quiz' };

/** A short opening moment ("Dec 15, 11:00 AM"): the year only when it is not this year. */
function shortMoment(at: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(at.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(at);
}

/** A lesson row keeps the learner's completion, release date and next step together. */
function SyllabusLesson({ lesson, locale, next }: { lesson: Lesson; locale: Locale; next: boolean }) {
  const t = useTranslations('courses.course');
  const tm = useTranslations('courses.mine');
  const teaching = useTranslations('learning');
  const { state, locks } = React.useContext(Access)!;
  const opensAt = locks[lesson.id];
  const access = state.kind === 'learner' && !!state.mine;
  const done = state.kind === 'learner' && state.done.has(lesson.id);
  const available = lesson.preview || access;
  const Icon = { video: Video, reading: BookOpen, quiz: ListChecks }[lesson.format];
  const row = (
    <>
      <Icon aria-hidden className="size-5 shrink-0 text-fg-3" />
      <span className="min-w-0 flex-1">
        {/* The title keeps its own direction but lines up with the page, whatever its language. */}
        <span className="block break-words text-sm font-medium"><bdi>{lesson.title}</bdi></span>
        <span className="block text-xs text-fg-3">{t(lesson.format)}</span>
      </span>
      {opensAt !== undefined ? (
        <span className="max-w-40 shrink-0 text-end text-xs text-fg-2 sm:max-w-none sm:whitespace-nowrap">
          {/* Fetched after load, so the browser's own time zone; minutes, never seconds. */}
          {opensAt ? teaching('opens', { date: shortMoment(new Date(opensAt), locale) }) : teaching('locked')}
        </span>
      ) : lesson.preview && !access ? <Badge tone="success">{t('free')}</Badge> : null}
      {next && <Badge tone="brand">{tm('upNextBadge')}</Badge>}
      {done ? <CircleCheck aria-label={t('lessonDone')} className="size-4 shrink-0 text-success" />
        : !available || opensAt !== undefined ? <LockKeyhole aria-label={t('locked')} className="size-4 shrink-0 text-fg-3" />
        : <ChevronRight aria-hidden className="icon-dir size-4 shrink-0 text-fg-3" />}
    </>
  );
  const rowClass = cn('flex min-h-12 items-center gap-3 rounded-md px-3 py-2', next && 'bg-brand-soft');
  return available ? (
    <UiLink href={`/${locale}/learn/${lesson.id}`} className={cn(rowClass, 'text-fg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')}>
      {row}
    </UiLink>
  ) : <div className={cn(rowClass, 'text-fg-2')}>{row}</div>;
}

/** The way back from a course page: the catalogue, or the learner's own courses once it is theirs. */
export function CourseBackLink({ locale, catalogue, mine }: { locale: Locale; catalogue: string; mine: string }) {
  const { state } = React.useContext(Access)!;
  const own = state.kind === 'learner' && !!state.mine;
  return (
    <UiLink
      href={`/${locale}/${own ? 'my-courses' : 'courses'}`}
      className="inline-flex min-h-6 items-center gap-1 rounded-xs text-sm font-medium text-fg-2 outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft aria-hidden className="icon-dir size-4" />
      {own ? mine : catalogue}
    </UiLink>
  );
}

/** Keep the review form available without competing with the course action. */
export function CourseReview({ children }: { children: React.ReactNode }) {
  const { state } = React.useContext(Access)!;
  const t = useTranslations('learning');
  if (state.kind !== 'learner' || !state.mine) return null;
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="secondary" className="self-start" />}>
        <MessageSquare aria-hidden />{t('reviewAccess')}
      </DialogTrigger>
      <DialogContent aria-label={t('reviewAccess')}>
        <DialogHeader className="absolute end-5 top-5" />
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Shown to visitors and to learners without access only (a free-preview count means nothing once you are in). */
export function ForVisitors({ children }: { children: React.ReactNode }) {
  const { state } = React.useContext(Access)!;
  return state.kind === 'learner' && state.mine ? null : <>{children}</>;
}

export type Chapter = { id: string; title: string; lessons: Lesson[] };

/**
 * The syllabus as chapters that open and close: the first one open for a
 * visitor; for a learner, the chapter they are in, with the next lesson marked.
 */
export function SyllabusChapters({ locale, chapters }: { locale: Locale; chapters: Chapter[] }) {
  const t = useTranslations('courses.course');
  const { state } = React.useContext(Access)!;
  const mine = state.kind === 'learner' ? state.mine : null;
  const nextId = mine && 'id' in mine.next ? mine.next.id : null;
  const current = nextId ? chapters.find((c) => c.lessons.some((l) => l.id === nextId))?.id : undefined;
  const shopping = state.kind === 'visitor' || (state.kind === 'learner' && !mine);
  const [open, setOpen] = React.useState<string[]>(chapters.slice(0, 1).map((c) => c.id));
  React.useEffect(() => {
    if (current) setOpen([current]);
    else if (shopping && window.matchMedia('(max-width: 40rem)').matches) setOpen([]);
  }, [current, shopping]);
  return (
    <Accordion multiple value={open} onValueChange={(v) => setOpen(v as string[])} className="overflow-hidden rounded-lg bg-surface shadow-card">
      {chapters.map((chapter, ci) => {
        const done = state.kind === 'learner' && state.mine ? chapter.lessons.filter((l) => state.done.has(l.id)).length : null;
        const finished = done !== null && done === chapter.lessons.length && done > 0;
        return (
          <AccordionItem key={chapter.id} value={chapter.id}>
            <AccordionTrigger className="px-3 py-2.5 sm:px-5 sm:py-4">
              <span className="flex items-center gap-3">
                <span aria-hidden className={cn('num grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold', finished ? 'bg-success-soft text-success' : 'bg-surface-2 text-fg-2')}>
                  {finished ? <CircleCheck className="size-4" /> : ci + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-card-title font-semibold"><bdi>{chapter.title}</bdi></span>
                  <span className="block text-xs font-normal text-fg-3">
                    {done === null ? t('lessonCount', { count: chapter.lessons.length }) : <bdi>{done}/{chapter.lessons.length}</bdi>}
                  </span>
                </span>
              </span>
            </AccordionTrigger>
            <AccordionPanel className="px-2 pb-2 sm:px-3">
              <ul>
                {chapter.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <SyllabusLesson locale={locale} lesson={lesson} next={lesson.id === nextId} />
                  </li>
                ))}
              </ul>
            </AccordionPanel>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}

export function CourseAccess({
  locale,
  slug,
  firstLessonId,
  previewLessonId,
  hasFinalQuiz,
  purchase,
}: {
  locale: Locale;
  slug: string;
  firstLessonId: string | null;
  previewLessonId: string | null;
  hasFinalQuiz: boolean;
  purchase?: React.ReactNode;
}) {
  const t = useTranslations('courses.course');
  const tm = useTranslations('courses.mine');
  const tc = useTranslations('courses.catalogue');
  const { state, retry } = React.useContext(Access)!;
  const here = `/${locale}/courses/${slug}`;
  const lesson = (id: string) => `/${locale}/learn/${id}`;
  if (state.kind === 'loading') return <Skeleton className="h-28 w-full rounded-lg" />;
  if (state.kind === 'error')
    return (
      <Alert
        tone="warning"
        title={t('loadFailed')}
        action={
          <Button size="sm" onClick={retry}>
            {t('retry')}
          </Button>
        }
      />
    );
  if (state.kind === 'learner' && state.mine) {
    const mine = state.mine;
    const action = libraryAction(mine, locale);
    return (
      <>
        <div className="flex flex-col gap-1.5">
          {/* The course is already theirs: no price or purchase, only the way on. */}
          <Badge tone="success" data-slot="owned" className="self-start">
            <CircleCheck aria-hidden />
            {tc('owned')}
          </Badge>
          <p className="flex items-baseline justify-between gap-3 text-sm text-fg-2">
            <span className="font-semibold text-fg">{t('yourProgress')}</span>
            <span className="num font-medium text-fg">{mine.percent}%</span>
          </p>
          <Progress value={mine.percent} aria-label={tm('progress', { done: mine.completedLessons, total: mine.totalLessons })} />
          <p className="text-xs text-fg-3">{tm('progress', { done: mine.completedLessons, total: mine.totalLessons })}</p>
        </div>
        {mine.completed ? (
          <Alert tone="success" title={t('completed')}>
            <UiLink href={`/${locale}/certificates`} className="underline">
              {t('seeCertificate')}
            </UiLink>
          </Alert>
        ) : null}
        {mine.next.kind !== 'overview' ? (
          <div className="flex flex-col gap-2">
            <LinkButton variant="primary" size="lg" block href={action.href}>
              {tm(action.label)}
              <ArrowRight aria-hidden className="icon-dir" />
            </LinkButton>
            {action.detail ? <p className="truncate text-center text-sm text-fg-3">{tm('nextShort', { title: action.detail })}</p> : null}
          </div>
        ) : mine.completed && firstLessonId ? (
          <LinkButton variant="primary" size="lg" block href={lesson(firstLessonId)}>
            {tm('review')}
          </LinkButton>
        ) : null}
        {hasFinalQuiz && mine.next.kind !== 'finalQuiz' ? (
          <LinkButton variant="secondary" block href={`${here}/quiz`}>
            <ListChecks aria-hidden />
            {t('finalQuiz')}
          </LinkButton>
        ) : null}
      </>
    );
  }
  return (
    <>
      {purchase}
      {!purchase && state.kind === 'learner' ? (
        <Alert tone="info" title={t('noAccess')}>
          {t(previewLessonId ? 'noAccessText' : 'askSchool')}
        </Alert>
      ) : null}
      {!purchase && state.kind === 'visitor' ? (
        <LinkButton
          variant="primary"
          size="lg"
          block
          href={`/${locale}/sign-in?next=${encodeURIComponent(here)}`}
          art={art.lock}
        >
          {t('signInToStart')}
        </LinkButton>
      ) : null}
      {previewLessonId ? (
        <LinkButton variant="plain" size="sm" block href={lesson(previewLessonId)}>
          <Eye aria-hidden />
          {t('watchPreview')}
        </LinkButton>
      ) : null}
    </>
  );
}

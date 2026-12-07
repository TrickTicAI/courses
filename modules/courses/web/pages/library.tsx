import { getTranslations } from 'next-intl/server';
import { CircleCheck, ListChecks, PlayCircle } from 'lucide-react';
import { Card, Cover, EmptyState, LinkButton, Progress, UiLink, art, cn } from '@platform/ui';
import type { LibraryItem } from '../../server/views';
import { libraryAction, libraryStatus } from '../../shared/library';
import { LibraryCard } from '../parts/course-card';
import { LibraryFilterMenu } from './library-filter';

const filters = ['all', 'inProgress', 'assessment', 'notStarted', 'done'] as const;
export type LibraryFilter = typeof filters[number];
export function libraryFilter(value?: string | string[]): LibraryFilter {
  return filters.find((filter) => filter === value) ?? 'all';
}
export function libraryPath(filter: LibraryFilter) {
  return filter === 'all' ? '/my-courses' : `/my-courses?status=${filter}`;
}

/**
 * The line under a course's name: what comes next in it, with its state in
 * colour and icon (finished in green, a quiz to pass in amber), so the state
 * reads on a phone too, where the cover has no room for a badge.
 */
export async function nextLine(course: LibraryItem, locale: string) {
  const t = await getTranslations({ locale, namespace: 'courses.mine' });
  const status = libraryStatus(course);
  const { next } = course;
  const line = (icon: React.ReactNode, text: string, tone?: string) => (
    <>
      {icon}
      <span className={cn('min-w-0 max-sm:truncate sm:line-clamp-2', tone)}>{text}</span>
    </>
  );
  if (status === 'done') return line(<CircleCheck aria-hidden className="text-success" />, t('finished'), 'font-medium text-success');
  if (next.kind === 'finalQuiz') return line(<ListChecks aria-hidden className="text-warning" />, t('finalQuizLeft'), 'font-medium text-warning');
  if (next.kind === 'lessonQuiz') return line(<ListChecks aria-hidden className="text-warning" />, t('lessonQuizLeft', { title: next.title }), 'font-medium text-warning');
  if (next.kind === 'lesson')
    return line(
      <PlayCircle aria-hidden className={status === 'notStarted' ? 'text-fg-3' : 'text-brand-text'} />,
      t(status === 'notStarted' ? 'firstLesson' : 'nextShort', { title: next.title }),
    );
  return line(null, t('viewCourse'));
}

/**
 * How far along a course is. A quiz still to pass counts as one more step, so a
 * course whose lessons are all done but whose quiz is not never shows a full bar.
 */
export function shownPercent(course: LibraryItem) {
  const quizLeft = !course.completed && (course.next.kind === 'finalQuiz' || course.next.kind === 'lessonQuiz');
  return quizLeft ? Math.round((100 * course.completedLessons) / (course.totalLessons + 1)) : course.percent;
}

function progressLine(course: LibraryItem, t: (key: string, values?: Record<string, string | number>) => string) {
  return t('progress', { done: course.completedLessons, total: course.totalLessons });
}

/** One of the learner's courses as a card, pointing at what to do next in it. */
export async function MyCourseCard({ course, locale, featured }: { course: LibraryItem; locale: string; featured?: boolean }) {
  const t = await getTranslations({ locale, namespace: 'courses.mine' });
  const action = libraryAction(course, locale);
  const tc = await getTranslations({ locale, namespace: 'courses' });
  const label =
    course.next.kind === 'lesson' ? tc(course.lastStudiedAt ? 'dashboard.continueLesson' : 'dashboard.startCourse') : tc('mine.' + action.label);
  return (
    <LibraryCard
      href={action.href}
      title={course.title}
      coverId={course.coverId}
      next={await nextLine(course, locale)}
      percent={shownPercent(course)}
      count={progressLine(course, t)}
      featured={featured}
      action={featured ? label : undefined}
    />
  );
}

/**
 * The library: the filters as tabs with their counts (a menu on a phone, where
 * five tabs do not fit), then the courses as a grid of cards.
 */
export async function CourseLibrary({
  courses,
  locale,
  selected,
}: {
  courses: LibraryItem[];
  locale: string;
  selected: LibraryFilter;
}) {
  const t = await getTranslations({ locale, namespace: 'courses.mine' });
  const url = `/${locale}/my-courses`;
  const count = (value: LibraryFilter) =>
    value === 'all' ? courses.length : courses.filter((course) => libraryStatus(course) === value).length;
  const shown = courses.filter((course) => selected === 'all' || libraryStatus(course) === selected);
  const options = filters
    .filter((value) => value === 'all' || value === selected || count(value) > 0)
    .map((value) => ({ value, label: t(value), count: count(value), href: `/${locale}${libraryPath(value)}` }));
  return (
    <>
      <nav aria-label={t('filterLabel')} className="border-b border-line max-sm:hidden">
        <ul className="-mb-px flex gap-6">
          {options.map((option) => (
            <li key={option.value}>
              <UiLink
                href={option.href}
                aria-current={option.value === selected ? 'page' : undefined}
                className={cn(
                  'inline-flex h-11 items-center gap-2 rounded-xs border-b-2 border-transparent text-base font-medium text-fg-2 outline-none',
                  'hover:text-fg focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-brand aria-[current=page]:text-fg',
                )}
              >
                {option.label}
                <span aria-hidden className="num rounded-full bg-surface-2 px-2 text-xs font-medium text-fg-2">
                  {option.count}
                </span>
              </UiLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="sm:hidden">
        <LibraryFilterMenu label={t('filterLabel')} options={options} selected={selected} />
      </div>
      {shown.length ? (
        <ul className={cn('grid gap-3 sm:gap-5', shown.length > 1 && 'sm:grid-cols-2 lg:grid-cols-3')}>
          {shown.map((course) => (
            <li key={course.id} className="flex min-w-0">
              <MyCourseCard course={course} locale={locale} featured={shown.length === 1} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          size="sm"
          art={art.book}
          title={t('emptyFilter')}
          action={<LinkButton href={url}>{t('showAll')}</LinkButton>}
        />
      )}
    </>
  );
}

export interface UpNext {
  chapter: { number: number; title: string } | null;
  /** The next lesson and the two after it in the course. */
  lessons: { id: string; title: string; current: boolean }[];
}

/**
 * The course the learner is in, as the home's first thing: its cover large at
 * the start, then the course, the chapter they are in, the progress (count at
 * the start, percentage at the end of one line), the lessons coming up and one
 * button that goes straight back in.
 */
export async function ContinueCard({ course, upNext, locale }: { course: LibraryItem; upNext: UpNext; locale: string }) {
  const t = await getTranslations({ locale, namespace: 'courses' });
  const action = libraryAction(course, locale);
  const tm = await getTranslations({ locale, namespace: 'courses.mine' });
  const count = progressLine(course, tm);
  const lesson = (id: string) => `/${locale}/learn/${id}`;
  return (
    <Card className="overflow-hidden lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <UiLink href={action.href} tabIndex={-1} aria-hidden className="block">
        <Cover
          src={course.coverId ? `/api/courses/media/${course.coverId}` : undefined}
          title={course.title}
          sizes="(min-width: 1280px) 680px, (min-width: 1024px) 53vw, 100vw"
          className="max-sm:aspect-[2/1] lg:aspect-auto lg:h-full lg:min-h-80"
        />
      </UiLink>
      <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-7">
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-brand-text">
            {upNext.chapter ? t('dashboard.chapterLine', upNext.chapter) : t('dashboard.continueTitle')}
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-pretty text-fg sm:text-2xl">
            <UiLink href={`/${locale}/courses/${course.slug}`} className="rounded-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {course.title}
            </UiLink>
          </h2>
        </div>
        <div className="flex flex-col gap-1.5">
          <Progress value={shownPercent(course)} aria-label={count} />
          <p className="flex items-baseline justify-between gap-3 text-sm text-fg-2">
            <span>{count}</span>
            <span className="num font-medium text-fg">{shownPercent(course)}%</span>
          </p>
        </div>
        {upNext.lessons.length ? (
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold tracking-wide text-fg-3 uppercase">{t('dashboard.upNext')}</p>
            <ol className="flex flex-col">
              {upNext.lessons.map((item, i) => (
                <li key={item.id} className={cn(i >= 2 && 'max-sm:hidden')}>
                  <UiLink
                    href={lesson(item.id)}
                    className={cn(
                      'flex min-h-10 items-center gap-3 rounded-md py-1.5 text-base outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ring',
                      item.current ? 'font-medium text-fg' : 'text-fg-2',
                    )}
                  >
                    <PlayCircle aria-hidden className={cn('size-5 shrink-0', item.current ? 'text-brand-text' : 'text-fg-3')} />
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  </UiLink>
                </li>
              ))}
            </ol>
          </div>
        ) : course.next.kind === 'finalQuiz' ? (
          <p className="flex items-center gap-2.5 text-base text-fg-2">
            <ListChecks aria-hidden className="size-5 shrink-0 text-warning" />
            {t('dashboard.finalQuizReady')}
          </p>
        ) : null}
        <LinkButton href={action.href} variant="primary" size="lg" className="mt-auto w-fit max-sm:w-full">
          {course.next.kind === 'lesson' ? t(course.lastStudiedAt ? 'dashboard.continueLesson' : 'dashboard.startCourse') : t('mine.' + action.label)}
        </LinkButton>
      </div>
    </Card>
  );
}

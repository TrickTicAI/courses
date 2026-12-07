import { getTranslations } from 'next-intl/server';
import { CalendarClock, CalendarDays, ChevronRight, ClipboardCheck, Clock3, Layers, ListOrdered, LockOpen, Users } from 'lucide-react';
import { Avatar, Badge, EmptyState, LinkButton, Panel, Progress, Timeline, UiLink, art, type TimelineItem } from '@platform/ui';
import type { QueueRow } from './owner-queue';

/** One lesson of the course as the overview reads it: its place, its rule, its task and who finished it. */
export type OverviewLesson = {
  id: string;
  chapter: number;
  chapterTitle: string;
  title: string;
  published: boolean;
  finished: number;
  task: boolean;
  waiting: number;
  rule?: { opensAt: Date | null; afterDays: number | null; requiredLessons: string[]; requiredQuiz: string | null };
};
export type OverviewLearner = { id: string; name: string; joined: Date; percent: number };

/**
 * A course as its teacher follows it: how far the learners got in each lesson, the work waiting for
 * a review, the learners themselves and when each lesson opens. Each part leads to its full view.
 */
export async function CourseOverview({
  locale,
  base,
  lessons,
  learners,
  queue,
  quizTitle,
}: {
  locale: string;
  base: string;
  lessons: OverviewLesson[];
  learners: OverviewLearner[];
  queue: QueueRow[];
  quizTitle: (id: string) => string | undefined;
}) {
  const t = await getTranslations({ locale, namespace: 'learning' });
  const number = new Intl.NumberFormat(locale);
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const total = learners.length;
  const titleOf = (id: string) => lessons.find((l) => l.id === id)?.title;
  const setup = (id: string) => `${base}?tab=curriculum&item=${id}`;

  // When a lesson opens for a learner, in words: a date, days after joining, then what they finish first.
  function opening(l: OverviewLesson) {
    const r = l.rule;
    if (!r) return null;
    const parts: string[] = [];
    if (r.opensAt) parts.push(t('opens', { date: day.format(r.opensAt) }));
    else if (r.afterDays !== null) parts.push(t('overview.afterDays', { days: r.afterDays }));
    for (const id of r.requiredLessons) {
      const title = titleOf(id);
      if (title) parts.push(t('overview.afterLesson', { title }));
    }
    const quiz = r.requiredQuiz ? quizTitle(r.requiredQuiz) : undefined;
    if (quiz) parts.push(t('needsQuiz', { title: quiz }));
    return parts.length ? parts.join(' · ') : null;
  }

  // The chart in one sentence: who finished the course, and the lesson before which most stop.
  const done = lessons.length ? Math.min(...lessons.map((l) => l.finished)) : 0;
  let drop: OverviewLesson | undefined;
  let fall = 0;
  lessons.forEach((l, i) => {
    const before = i ? lessons[i - 1].finished : total;
    if (before - l.finished > fall) {
      fall = before - l.finished;
      drop = l;
    }
  });
  const sentence = total
    ? [t('overview.finishedCourse', { done, total }), drop && drop.finished < total ? t('overview.drop', { title: drop.title }) : null]
        .filter(Boolean)
        .join(' ')
    : t('overview.noLearnersYet');

  const progressPanel = (
    <Panel flush icon={<ListOrdered />} title={t('overview.progress')} info={t('overview.progressInfo')} count={number.format(lessons.length)}>
      <p className="border-b border-line px-5 py-3 text-base text-fg-2">{sentence}</p>
      {lessons.length ? (
        <ol className="flex flex-col">
          {lessons.map((l, i) => {
            const share = total ? Math.round((l.finished * 100) / total) : 0;
            const rule = opening(l);
            const newChapter = !i || lessons[i - 1].chapter !== l.chapter;
            return (
              <li key={l.id} className="flex flex-col">
                {newChapter ? (
                  <span className="flex items-center gap-2 border-b border-line bg-surface-2/50 px-5 py-2 text-sm font-medium text-fg-2">
                    <Layers aria-hidden className="size-4 text-fg-3" />
                    <span className="text-fg-3">{t('chapterN', { n: l.chapter })}</span>
                    <span dir="auto" className="min-w-0 truncate text-fg">
                      {l.chapterTitle}
                    </span>
                  </span>
                ) : null}
                <UiLink
                  href={setup(l.id)}
                  className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,14rem)_5.5rem_1rem]"
                >
                  <span aria-hidden className="num flex size-8 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-fg-2">
                    {number.format(i + 1)}
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span dir="auto" className="min-w-0 text-base font-medium text-fg">
                        {l.title}
                      </span>
                      {!l.published ? <Badge>{t('draft')}</Badge> : null}
                      {l.waiting ? <Badge tone="warning">{t('toReview', { count: l.waiting })}</Badge> : null}
                    </span>
                    {rule || l.task ? (
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-3">
                        {l.task ? (
                          <span className="inline-flex items-center gap-1.5">
                            <ClipboardCheck aria-hidden className="size-3.5" />
                            {t('assignment')}
                          </span>
                        ) : null}
                        {rule ? (
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <CalendarClock aria-hidden className="size-3.5 shrink-0" />
                            <span className="min-w-0">{rule}</span>
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                  <Progress
                    value={share}
                    size="sm"
                    tone={total && l.finished === total ? 'success' : 'brand'}
                    aria-label={t('overview.lessonShare', { title: l.title, done: l.finished, total })}
                    className="col-span-2 col-start-2 md:col-span-1 md:col-start-auto max-md:order-last"
                  />
                  <span className="num text-end text-sm whitespace-nowrap text-fg-2 max-md:col-start-3 max-md:row-start-1">
                    {t('overview.ofLearners', { done: l.finished, total })}
                  </span>
                  <ChevronRight aria-hidden className="icon-dir size-4 text-fg-3 max-md:hidden" />
                </UiLink>
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState art={art.book} title={t('noLessons')} description={t('noLessonsText')} />
      )}
    </Panel>
  );

  // The work waiting for a review: the oldest first, so nobody waits longest.
  const waiting = queue.filter((r) => r.latest && r.state === 'pending').sort((a, b) => a.at.localeCompare(b.at));
  const ago = (iso: string) => {
    const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000));
    return hours < 24 ? t('overview.hoursAgo', { count: hours }) : t('overview.daysAgo', { count: Math.round(hours / 24) });
  };
  const reviewPanel = (
    <Panel
      flush
      icon={<ClipboardCheck />}
      title={t('overview.waiting')}
      count={waiting.length ? number.format(waiting.length) : undefined}
      action={
        queue.length ? (
          <LinkButton size="sm" variant="ghost" href={`${base}?tab=queue`} aria-label={`${t('overview.seeAll')}: ${t('queue')}`}>
            {t('overview.seeAll')}
          </LinkButton>
        ) : undefined
      }
    >
      {waiting.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {waiting.slice(0, 4).map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-3">
              <Avatar name={r.name} decorative />
              <span className="flex min-w-0 flex-1 flex-col">
                <span dir="auto" className="truncate text-base font-medium text-fg">
                  {r.name}
                </span>
                <span className="text-sm text-fg-3">
                  <span dir="auto">{r.lesson}</span> · <span className="whitespace-nowrap">{ago(r.at)}</span>
                </span>
              </span>
              <LinkButton size="sm" variant="secondary" href={`${base}?tab=queue`} aria-label={`${t('reviewShort')}: ${r.name}`}>
                {t('reviewShort')}
              </LinkButton>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-3 px-5 py-4">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success [&_svg]:size-4.5">
            <ClipboardCheck />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-base font-medium text-fg">{t('emptyWaiting')}</span>
            <span className="text-sm text-fg-3">{queue.length ? t('emptyWaitingText') : t('emptyQueueText')}</span>
          </span>
        </div>
      )}
    </Panel>
  );

  // The release schedule as a timeline: each lesson in order with the moment it opens.
  const schedule: TimelineItem[] = lessons.map((l) => {
    const r = l.rule;
    const dated = r?.opensAt ?? null;
    return {
      id: l.id,
      title: (
        <UiLink href={setup(l.id)} dir="auto" className="text-fg hover:underline">
          {l.title}
        </UiLink>
      ),
      detail: opening(l) ?? t('overview.fromStart'),
      icon: dated ? <CalendarDays /> : r?.afterDays !== null && r?.afterDays !== undefined ? <Clock3 /> : r ? <CalendarClock /> : <LockOpen />,
      tone: !l.published ? 'neutral' : dated && dated > new Date() ? 'info' : r ? 'warning' : 'success',
    };
  });
  const schedulePanel = (
    <Panel icon={<CalendarClock />} title={t('overview.schedule')} info={t('releaseInfo')}>
      {schedule.length ? <Timeline items={schedule} label={t('overview.schedule')} /> : <p className="text-base text-fg-3">{t('noLessons')}</p>}
    </Panel>
  );

  // The learners furthest behind first: they are the ones a teacher looks for.
  const shown = [...learners].sort((a, b) => a.percent - b.percent || a.name.localeCompare(b.name)).slice(0, 3);
  const learnersPanel = (
    <Panel
      flush
      icon={<Users />}
      title={t('learners')}
      count={number.format(total)}
      action={
        total ? (
          <LinkButton size="sm" variant="ghost" href={`${base}?tab=roster`} aria-label={`${t('overview.seeAll')}: ${t('learners')}`}>
            {t('overview.seeAll')}
          </LinkButton>
        ) : undefined
      }
    >
      {total ? (
        <ul className="flex flex-col divide-y divide-line">
          {shown.map((p) => (
            <li key={p.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-5 py-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,12rem)_3rem]">
              <Avatar name={p.name} decorative />
              <span className="flex min-w-0 flex-col">
                <span dir="auto" className="truncate text-base font-medium text-fg">
                  {p.name}
                </span>
                <span className="text-sm text-fg-3">{t('overview.joinedOn', { date: day.format(p.joined) })}</span>
              </span>
              <Progress
                value={p.percent}
                size="sm"
                tone={p.percent === 100 ? 'success' : 'brand'}
                aria-label={t('progressOf', { name: p.name })}
                className="col-span-3 col-start-2 sm:col-span-1 sm:col-start-auto max-sm:order-last"
              />
              <span className="num text-end text-sm font-medium text-fg max-sm:col-start-3 max-sm:row-start-1">
                {new Intl.NumberFormat(locale, { style: 'percent' }).format(p.percent / 100)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState art={art.people} title={t('noLearners')} description={t('noLearnersText')} />
      )}
    </Panel>
  );

  return (
    // The work waiting for a review leads on a phone; on a wide screen it heads the side column, with
    // the schedule under it, beside the lesson progress and the learners.
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-start-1">{reviewPanel}</div>
      <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {progressPanel}
        {learnersPanel}
      </div>
      <div className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-start-2">{schedulePanel}</div>
    </div>
  );
}

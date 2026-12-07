'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Award, Check, ChevronLeft, ChevronRight, ListChecks } from 'lucide-react';
import { Alert, Button, LessonOutline, LinkButton, PlayerLayout, toast, type OutlineSection } from '@platform/ui';
import type { Block, Locale } from '../../server/content';
import { ApiError, call, useErrorText } from '../lib/client';
import { Blocks } from '../content/blocks';
import dynamic from 'next/dynamic';
import type { LearnerQuiz } from '../parts/quiz';
const QuizCard = dynamic(() => import('../parts/quiz').then((m) => m.QuizCard));

type Progress = { completedLessons: number; totalLessons: number; percent: number; completed: boolean; resumeLessonId: string | null };
type LessonView = {
  id: string;
  courseId: string;
  title: string;
  blocks: Block[];
  titleLocale: Locale;
  blocksLocale: Locale;
  preview: boolean;
  previousId: string | null;
  nextId: string | null;
  watched: Record<string, number>;
  completed: boolean;
};
type Result = { completed: boolean; watched: Record<string, number>; course: Progress };

export function LessonPlayer({
  locale,
  lesson,
  course,
  schoolNavigation,
  sections,
  progress: initialProgress,
  access,
  signedIn,
  lessonQuizzes,
  finalQuizState,
  extras,
}: {
  locale: Locale;
  lesson: LessonView;
  course: { id: string; slug: string; title: string };
  schoolNavigation: React.ReactNode;
  sections: { title: string; items: { id: string; title: string; completed: boolean; state: 'done' | 'current' | 'todo' | 'locked' }[] }[];
  progress: Progress | null;
  access: boolean;
  signedIn: boolean;
  lessonQuizzes: LearnerQuiz[];
  finalQuizState?: 'done' | 'todo';
  extras: React.ReactNode;
}) {
  const t = useTranslations('courses.lesson');
  const errorText = useErrorText();
  const router = useRouter();
  const [completed, setCompleted] = React.useState(lesson.completed);
  const [progress, setProgress] = React.useState(initialProgress);
  const [pending, setPending] = React.useState(false);
  const href = (id: string) => `/${locale}/learn/${id}`;
  const courseHref = `/${locale}/courses/${course.slug}`;
  const hasVideo = lesson.blocks.some((b) => b.type === 'video');

  const send = React.useCallback(
    async (body: { complete?: boolean; video?: { id: string; percent: number } }) => {
      const result = await call<Result>('POST', `/api/courses/lessons/${lesson.id}/progress?locale=${locale}`, body);
      setCompleted(result.completed);
      setProgress(result.course);
      return result;
    },
    [lesson.id, locale],
  );

  // Opening a lesson records the visit, so "continue" returns here.
  React.useEffect(() => {
    if (access) send({}).catch(() => undefined);
  }, [access, send]);

  // Whether this lesson is done as far as this page knows: a video finishing it says so once,
  // when it turns done, not again on every later progress report (95%, 100%).
  const done = React.useRef(lesson.completed);
  const onVideoPercent = React.useCallback(
    (id: string, percent: number) => {
      if (!access) return;
      send({ video: { id, percent } }).then(
        (r) => {
          if (r.completed && !done.current) toast.success(t('completed'));
          done.current = r.completed;
        },
        () => toast.error(t('saveFailed')),
      );
    },
    [access, send, t],
  );

  async function complete() {
    setPending(true);
    try {
      const result = await send({ complete: true });
      done.current = true;
      toast.success(t('completed'));
      if (!result.course.completed && lesson.nextId) router.push(href(lesson.nextId));
      else router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError && e.code === 'completion_requirements' ? (hasVideo ? t('needsVideo') : errorText(e)) : errorText(e));
    } finally {
      setPending(false);
    }
  }

  const outline: OutlineSection[] = sections.map((s, si) => ({
    title: s.title,
    number: String(si + 1).padStart(2, '0'),
    items: s.items.map((i) => ({
      title: i.title,
      href: href(i.id),
      state: i.state,
      completed: i.id === lesson.id ? completed : i.completed,
    })),
  }));
  if (finalQuizState) outline.push({ title: t('quizzes'), uncounted: true, items: [{ title: t('finalQuiz'), href: `${courseHref}/quiz`, state: finalQuizState }] });
  const chapterIndex = sections.findIndex((s) => s.items.some((i) => i.id === lesson.id));
  const all = sections.flatMap((s) => s.items);
  const lessonNumber = all.findIndex((i) => i.id === lesson.id) + 1;

  const accessible = all.filter((item) => item.state !== 'locked');
  const position = accessible.findIndex((item) => item.id === lesson.id);
  const previousId = accessible[position - 1]?.id;
  const nextId = accessible[position + 1]?.id;
  const next = nextId ? (
    completed || !access ? (
      <LinkButton variant="primary" href={href(nextId)}>
        {t('next')}
        <ChevronRight aria-hidden className="icon-dir" />
      </LinkButton>
    ) : (
      <Button variant="primary" onClick={complete} disabled={pending}>
        {t('completeNext')}
      </Button>
    )
  ) : access && !completed ? (
    <Button variant="primary" onClick={complete} disabled={pending}>
      <Check aria-hidden />
      {t('complete')}
    </Button>
  ) : finalQuizState && access ? (
    <LinkButton variant="primary" href={`${courseHref}/quiz`}>
      <ListChecks aria-hidden />
      {t('finalQuiz')}
    </LinkButton>
  ) : (
    <LinkButton variant="primary" href={courseHref}>
      {t('back')}
    </LinkButton>
  );

  return (
    <PlayerLayout
      schoolNavigation={schoolNavigation}
      back={{ href: courseHref, label: t('back') }}
      courseTitle={course.title}
      progress={progress && { value: progress.percent, label: t('lessonsComplete', { done: progress.completedLessons, total: progress.totalLessons }) }}
      outlineTitle={t('outline')}
      outline={(close) => <LessonOutline sections={outline} onNavigate={close} />}
      footer={
        <>
          {previousId ? (
            <LinkButton variant="ghost" href={href(previousId)} className="max-sm:px-3" aria-label={t('previous')}>
              <ChevronLeft aria-hidden className="icon-dir" />
              <span className="max-sm:sr-only">{t('previous')}</span>
            </LinkButton>
          ) : (
            <span />
          )}
          {next}
        </>
      }
    >
      {!access ? (
        <Alert
          tone="info"
          title={t('previewBanner')}
          action={
            <LinkButton
              variant="secondary"
              size="sm"
              href={signedIn ? courseHref : `/${locale}/sign-in?next=${encodeURIComponent(href(lesson.id))}`}
            >
              {signedIn ? t('toCourse') : t('signInTitle')}
            </LinkButton>
          }
        >
          {t('previewText')}
        </Alert>
      ) : null}
      {progress?.completed ? (
        <Alert
          tone="success"
          title={t('courseDone')}
          action={
            <LinkButton variant="secondary" size="sm" href={`/${locale}/certificates`}>
              <Award aria-hidden />
              {t('seeCertificate')}
            </LinkButton>
          }
        >
          {t('courseDoneText')}
        </Alert>
      ) : null}
      <header className="flex flex-col gap-2">
        {chapterIndex >= 0 ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-brand-text">
            <span>{t('chapter', { number: chapterIndex + 1, title: sections[chapterIndex]!.title })}</span>
            <span aria-hidden className="text-fg-3">·</span>
            <span className="num text-fg-3">{t('lessonOf', { n: lessonNumber, total: all.length })}</span>
          </p>
        ) : null}
        <h1 lang={lesson.titleLocale} dir={direction(lesson.titleLocale)} className="text-xl font-semibold tracking-tight text-fg sm:text-3xl">{lesson.title}</h1>
      </header>
      <Blocks contentLocale={lesson.blocksLocale} blocks={lesson.blocks} title={lesson.title} watched={lesson.watched} onVideoPercent={access ? onVideoPercent : undefined} />
      {completed && access ? (
        <p className="inline-flex items-center gap-2 text-base text-success">
          <Check aria-hidden className="size-5" />
          {t('completed')}
        </p>
      ) : null}
      {access && lessonQuizzes.length ? (
        <section id="lesson-quizzes" className="flex flex-col gap-4" aria-label={t('quizzes')}>
          {lessonQuizzes.map((quiz) => (
            <QuizCard
              key={quiz.id}
              quiz={quiz}
              locale={locale}
              onPassed={() => {
                send({ complete: true }).catch(() => undefined);
              }}
            />
          ))}
        </section>
      ) : null}
      {extras}
    </PlayerLayout>
  );
}

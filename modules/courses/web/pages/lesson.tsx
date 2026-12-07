import { type InterfaceLocale } from '../../../../platform/i18n/locales';
import { getTranslations } from 'next-intl/server';
import { ChevronRight } from 'lucide-react';
import { getSetting } from '../../../../platform/settings';
import { notFound } from 'next/navigation';
import { LinkButton, LocalDate, StatusPage, art } from '@platform/ui';
import { getLesson, getCourseProgress, progressOutline } from '../../server/learning';
import { readPublished, summarize } from '../../server/curriculum';
import { learnerQuizzes } from '../../server/quizzes';
import { hasCourseAccess } from '../../server/access-filter';
import { attempt, pageLocale, pageMetadata, viewer } from '../lib/server';
import { db } from '../../../../platform/db';
import { releaseStatuses } from '../../../release-rules';
import { LessonPlayer } from './lesson-client';

type Props = { params: Promise<{ locale: string; lessonId: string }> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(locale: InterfaceLocale, lessonId: string) {
  if (!uuid.test(lessonId)) notFound();
  const v = await viewer();
  const lesson = await attempt(() => getLesson(lessonId, v?.id, locale, v?.role));
  return { v, lesson };
}

export async function generateMetadata({ params }: Props) {
  const { lessonId } = await params;
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses' });
  const { lesson } = await load(locale, lessonId);
  if (!lesson.ok)
    return pageMetadata({ locale, path: `/learn/${lessonId}`, title: t('lesson.accessTitle'), description: t('lesson.accessText'), index: false });
  const course = summarize(await readPublished(lesson.value.courseId), locale);
  return pageMetadata({
    locale,
    path: `/learn/${lessonId}`,
    title: `${lesson.value.title} · ${course.title}`,
    description: course.description.slice(0, 200),
    index: lesson.value.preview,
  });
}

/** One lesson in the player: outline, content, quizzes and the way on. */
export default async function LessonPage({ params, locked, extras }: Props & {
  locked: (props: { locale: InterfaceLocale; lessonId: string; userId?: string }) => React.ReactNode;
  extras: (props: { lessonId: string; courseId: string; userId: string }) => React.ReactNode;
}) {
  const { lessonId } = await params;
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.lesson' });
  const { v, lesson } = await load(locale, lessonId);
  if (!lesson.ok) {
    if (lesson.code === 'lesson_locked')
      return locked({ locale, lessonId, userId: v?.id });
    if (lesson.status === 404) notFound();
    const signIn = lesson.status === 401;
    return (
      <StatusPage
        art={art.lock}
        title={t(signIn ? 'signInTitle' : 'accessTitle')}
        description={t(signIn ? 'signInText' : 'accessText')}
        action={
          signIn ? (
            <LinkButton variant="primary" href={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/learn/${lessonId}`)}`}>
              {t('signInTitle')}
            </LinkButton>
          ) : (
            <LinkButton variant="primary" href={`/${locale}/courses`}>
              {t('toCourse')}
            </LinkButton>
          )
        }
      />
    );
  }
  const view = lesson.value;
  const tree = await readPublished(view.courseId);
  const syllabus = summarize(tree, locale);
  const access = v ? await hasCourseAccess(v.id, view.courseId) : false;
  const [outline, progress, quizzes] = access && v
    ? await Promise.all([progressOutline(v.id, view.courseId), getCourseProgress(v.id, view.courseId), learnerQuizzes(view.courseId, v.id, locale)])
    : [[], null, []];
  const locks = await releaseStatuses(db(), tree, v?.id);
  const [teaching, nav, schoolName, logo] = await Promise.all([
    getTranslations({ locale, namespace: 'learning' }),
    getTranslations({ locale, namespace: 'courses.nav' }),
    getSetting('site.name'),
    getSetting('settings.logo'),
  ]);
  // When a locked lesson opens, under its title, in the learner's own time zone.
  const opensNote = (date: Date) => <LocalDate value={date} locale={locale} template={teaching('opens', { date: '{date}' })} />;
  const finals = quizzes.filter((q) => !q.lessonId);
  const finalsPassed = finals.every((quiz) =>
    quiz.attempts.some((attempt) => attempt.version === quiz.version && attempt.passed),
  );
  const done = new Set(outline.filter((o) => o.completed).map((o) => o.lessonId));
  return (
    <LessonPlayer
      key={view.id}
      locale={locale}
      schoolNavigation={
        // On a computer: the school, then a link to My courses and a breadcrumb separator before the
        // course's name (the player's own link, which keeps its back arrow on smaller screens).
        <div className="hidden min-w-0 items-center gap-3 lg:flex">
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-fg">
            {logo ? (
              <img src={logo} alt="" className="size-6 shrink-0 rounded-sm object-contain" />
            ) : (
              <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-sm bg-brand text-xs text-on-brand">{schoolName.trim().charAt(0)}</span>
            )}
            <span className="truncate">{schoolName}</span>
          </span>
          <span aria-hidden className="h-5 w-px shrink-0 bg-line" />
          <a href={`/${locale}/my-courses`} className="inline-flex shrink-0 items-center rounded-md px-2 py-2 text-sm font-medium text-fg-2 hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring">
            {nav('myCourses')}
          </a>
          <ChevronRight aria-hidden className="icon-dir -mx-1.5 size-4 shrink-0 text-fg-3" />
        </div>
      }
      lesson={view}
      course={{ id: syllabus.id, slug: syllabus.slug, title: syllabus.title }}
      sections={syllabus.sections.map((s) => ({
        title: s.title,
        items: s.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          note: locks.get(l.id)?.locked && locks.get(l.id)?.opensAt ? opensNote(locks.get(l.id)!.opensAt!) : undefined,
          completed: done.has(l.id),
          state:
            l.id === view.id
              ? 'current'
              : locks.get(l.id)?.locked
                ? 'locked'
                : done.has(l.id)
                  ? 'done'
                  : access || l.preview
                    ? 'todo'
                    : 'locked',
        })),
      }))}
      progress={progress}
      access={access}
      signedIn={!!v}
      lessonQuizzes={quizzes.filter((q) => q.lessonId === view.id)}
      extras={access && v ? extras({ userId: v.id, lessonId: view.id, courseId: view.courseId }) : null}
      finalQuizState={finals.length ? (finalsPassed ? 'done' : 'todo') : undefined}
    />
  );
}

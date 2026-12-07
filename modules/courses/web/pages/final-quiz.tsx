import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import {
  Alert,
  Breadcrumb,
  Card,
  Container,
  Cover,
  EmptyState,
  LinkButton,
  PageHeader,
  Progress,
  art,
} from '@platform/ui';
import { ArrowRight } from 'lucide-react';
import { hasCourseAccess } from '../../server/access-filter';
import { getCourseProgress } from '../../server/learning';
import { learnerQuizzes } from '../../server/quizzes';
import { LearnerFrame } from '../../../../platform/frame/learner';
import { publishedCourse } from '../lib/data';
import { found, mediaUrl, pageLocale, requireViewer, staticMetadata } from '../lib/server';
import { QuizList } from './final-quiz-client';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'finalQuiz', `/courses/${(await params).slug}/quiz`, false);
}

/** The course's own quizzes, taken after the lessons. */
export default async function FinalQuizPage({ params }: Props) {
  const { slug } = await params;
  const locale = await pageLocale(params);
  const v = await requireViewer(locale, `/courses/${slug}/quiz`);
  const t = await getTranslations({ locale, namespace: 'courses' });
  const { syllabus } = await found(() => publishedCourse(slug, locale));
  const courseHref = `/${locale}/courses/${syllabus.slug}`;
  if (!(await hasCourseAccess(v.id, syllabus.id))) redirect(courseHref);
  const [quizzes, progress] = await Promise.all([
    learnerQuizzes(syllabus.id, v.id, locale),
    getCourseProgress(v.id, syllabus.id),
  ]);
  const finals = quizzes.filter((q) => !q.lessonId);
  return (
    <LearnerFrame locale={locale} path={`/courses/${syllabus.slug}/quiz`}>
      <Container className="py-8 sm:py-10">
        {/* The quiz, with the course and its progress beside it on a computer. */}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
          <div className="flex min-w-0 flex-col gap-8">
            <PageHeader
              crumb={
                <Breadcrumb
                  items={[
                    { label: t('nav.myCourses'), href: `/${locale}/my-courses` },
                    { label: syllabus.title, href: courseHref },
                    { label: t('lesson.finalQuiz') },
                  ]}
                />
              }
              title={t('lesson.finalQuiz')}
              meta={syllabus.title}
            />
            {progress.completed ? (
              <Alert
                tone="success"
                title={t('lesson.courseDone')}
                action={
                  <LinkButton variant="secondary" size="sm" href={`/${locale}/certificates`}>
                    {t('lesson.seeCertificate')}
                  </LinkButton>
                }
              >
                {t('lesson.courseDoneText')}
              </Alert>
            ) : null}
            {finals.length ? (
              <QuizList locale={locale} quizzes={finals} />
            ) : (
              <EmptyState art={art.quiz} title={t('quiz.none')} />
            )}
          </div>
          <aside
            aria-labelledby="quiz-course"
            className="lg:sticky lg:top-20 lg:mt-11 lg:self-start"
          >
            <Card className="overflow-hidden">
              <Cover
                src={syllabus.coverId ? mediaUrl(syllabus.coverId) : undefined}
                title={syllabus.title}
              />
              <div className="flex flex-col gap-3 p-5">
                <h2 id="quiz-course" className="text-base font-semibold text-fg">
                  {syllabus.title}
                </h2>
                <div className="flex flex-col gap-1.5">
                  <Progress
                    value={progress.percent}
                    size="sm"
                    tone={progress.completed ? 'success' : 'brand'}
                    aria-label={t('course.yourProgress')}
                  />
                  <p className="flex items-baseline justify-between gap-3 text-xs text-fg-3">
                    <span>
                      {t('mine.progress', {
                        done: progress.completedLessons,
                        total: progress.totalLessons,
                      })}
                    </span>
                    <span
                      className={
                        progress.completed
                          ? 'num font-medium text-success'
                          : 'num font-medium text-fg-2'
                      }
                    >
                      {progress.percent}%
                    </span>
                  </p>
                </div>
                <LinkButton href={courseHref} variant="ghost" size="sm" className="w-fit">
                  {t('quiz.coursePage')}
                  <ArrowRight aria-hidden className="icon-dir" />
                </LinkButton>
              </div>
            </Card>
          </aside>
        </div>
      </Container>
    </LearnerFrame>
  );
}

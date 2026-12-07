import { getTranslations } from 'next-intl/server';
import { Award, Eye, Languages, Layers, ListChecks } from 'lucide-react';
import { Avatar, Card, Container, Cover } from '@platform/ui';
import { getSetting } from '../../../../platform/settings';
import { courseSchema } from '../../../search-visibility';
import { adminQuizzes } from '../../server/quizzes';
import { lessonText, type Locale } from '../../server/content';
import { publicSections } from '../../server/curriculum';
import { PublicFrame } from '../../../../platform/frame/public';
import { counts, publishedCourse } from '../lib/data';
import { attempt, found, mediaUrl, pageLocale, pageMetadata } from '../lib/server';
import { CourseAccess, CourseAccessProvider, CourseBackLink, CourseReview, ForVisitors, SyllabusChapters, type Chapter } from './course-access';

type Params = { locale: string; slug: string };
type Props = { params: Promise<Params> };

/**
 * The billing module's boundary: it renders its price, coupon and buy or enrol
 * action here when the viewer has no access.
 */
export type PurchaseSlot = (context: { courseId: string; slug: string; locale: Locale }) => React.ReactNode;

export async function generateMetadata({ params }: Props) {
  const p = await params;
  const locale = await pageLocale(params);
  const outcome = await attempt(() => publishedCourse(p.slug, locale));
  if (!outcome.ok) {
    const t = await getTranslations({ locale, namespace: 'courses.meta' });
    return pageMetadata({ locale, path: `/courses/${p.slug}`, title: t('missing.title'), description: t('missing.description'), index: false });
  }
  const s = outcome.value.syllabus;
  return pageMetadata({
    locale,
    path: `/courses/${s.slug}`,
    title: s.title,
    description: s.description.slice(0, 200),
    image: '/' + locale + '/courses/' + s.slug + '/share.png',
  });
}

export async function CoursePage({ params, purchase, reviews, reviewEditor }: Props & {
  purchase?: PurchaseSlot;
  reviews?: (props: { locale: Locale; courseId: string }) => React.ReactNode;
  reviewEditor?: (courseId: string) => React.ReactNode;
}) {
  const p = await params;
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.course' });
  const tm = await getTranslations({ locale, namespace: 'courses.mine' });
  const { syllabus, tree } = await found(() => publishedCourse(p.slug, locale));
  const n = counts(syllabus);
  const [schema, logo, quizzes] = await Promise.all([
    courseSchema(syllabus, locale),
    getSetting('settings.logo'),
    adminQuizzes(syllabus.id),
  ]);
  const hasFinalQuiz = quizzes.some((quiz) => !quiz.lessonId);
  const lessonQuizzes = new Set(quizzes.map((quiz) => quiz.lessonId));
  // Only a lesson's format crosses the client boundary. Its blocks stay on the server.
  const videos = new Set(publicSections(tree).flatMap((section) => section.lessons
    .filter((lesson) => lessonText(lesson.translations, locale, tree.defaultLocale).blocks.some((block) => block.type === 'video'))
    .map((lesson) => lesson.id)));
  const chapters: Chapter[] = syllabus.sections.map((section) => ({
    ...section,
    lessons: section.lessons.map((lesson) => ({
      ...lesson,
      format: videos.has(lesson.id) ? 'video' : lessonQuizzes.has(lesson.id) ? 'quiz' : 'reading',
    })),
  }));
  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  const firstPreview = lessons.find((lesson) => lesson.preview);
  const bilingual = !!(tree.translations.en?.title && tree.translations.he?.title);
  return (
    <PublicFrame locale={locale} path={`/courses/${syllabus.slug}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
      <CourseAccessProvider key={locale + syllabus.id} locale={locale} courseId={syllabus.id}>
        <Container className="pb-8 pt-4 sm:pb-14 sm:pt-7">
          <header className="mb-4 flex flex-col items-start gap-1.5 sm:mb-5">
            <nav aria-label={t('catalogue')} className="sm:mb-3">
              <CourseBackLink locale={locale} catalogue={t('catalogue')} mine={tm('title')} />
            </nav>
            <h1 dir="auto" className="max-w-full text-xl font-bold tracking-tight text-fg sm:text-2xl">{syllabus.title}</h1>
            {syllabus.description && (
              <p dir="auto" className="max-w-prose whitespace-pre-line break-words text-base leading-relaxed text-fg-2">{syllabus.description}</p>
            )}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-2 [&_svg]:size-4 [&_svg]:text-fg-3">
              <span className="inline-flex items-center gap-1.5"><Layers aria-hidden />{t('syllabusMeta', { sections: n.sections, lessons: n.lessons })}</span>
              {n.previews > 0 && (
                <ForVisitors>
                  <span className="inline-flex items-center gap-1.5"><Eye aria-hidden />{t('previewCount', { count: n.previews })}</span>
                </ForVisitors>
              )}
            </p>
          </header>
          <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.36fr)]">
            <Cover
              src={syllabus.coverId ? mediaUrl(syllabus.coverId) : undefined}
              title={syllabus.title}
              description={syllabus.description}
              priority
              sizes="(min-width: 1280px) 800px, (min-width: 1024px) 62vw, 100vw"
              ratio={syllabus.coverId ? 'wide' : 'video'}
              className="w-full rounded-lg shadow-card"
            />
            <aside aria-label={t('access')} className="flex min-w-0 flex-col gap-1.5 sm:gap-3 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:row-span-2">
              <Card className="gap-3 p-4 sm:p-5">
                <CourseAccess
                  locale={locale}
                  slug={syllabus.slug}
                  firstLessonId={lessons[0]?.id ?? null}
                  previewLessonId={firstPreview?.id ?? null}
                  hasFinalQuiz={hasFinalQuiz}
                  purchase={purchase?.({ courseId: syllabus.id, slug: syllabus.slug, locale })}
                />
                <ForVisitors>
                  <ul aria-label={t('includes')} className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line pt-3 text-sm text-fg-2 lg:flex-col [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-3">
                    <li className="flex items-center gap-2"><Award aria-hidden />{t('certificateIncluded')}</li>
                    {hasFinalQuiz && <li className="flex items-center gap-2"><ListChecks aria-hidden />{t('finalQuiz')}</li>}
                    {bilingual && <li className="flex items-center gap-2"><Languages aria-hidden />{t('bothLanguages')}</li>}
                  </ul>
                </ForVisitors>
              </Card>
              <div className="flex items-center gap-2.5 px-1 py-1 sm:rounded-lg sm:bg-surface sm:p-4 sm:shadow-card">
                <Avatar name={schema.provider.name} src={logo ?? undefined} decorative />
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <p className="text-xs font-medium text-fg-3">{t('publisher')}</p>
                  <p className="break-words text-base font-semibold text-fg"><bdi>{schema.provider.name}</bdi></p>
                </div>
              </div>
            </aside>
            <div className="flex min-w-0 flex-col gap-4 sm:gap-7 lg:col-start-1">
              <section aria-labelledby="course-syllabus">
                <h2 id="course-syllabus" className="mb-2 text-md font-semibold text-fg sm:text-lg">{t('syllabus')}</h2>
                {chapters.length ? (
                  <SyllabusChapters locale={locale} chapters={chapters} />
                ) : (
                  <p className="text-base text-fg-3">{t('noLessons')}</p>
                )}
              </section>
              {reviews?.({ locale, courseId: syllabus.id })}
              {reviewEditor && <CourseReview>{reviewEditor(syllabus.id)}</CourseReview>}
            </div>
          </div>
        </Container>
      </CourseAccessProvider>
    </PublicFrame>
  );
}

export default CoursePage;

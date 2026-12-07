import { getTranslations } from 'next-intl/server';
import { ArrowRight, Award, Bell, Download, ExternalLink } from 'lucide-react';
import { Card, Container, EmptyState, LinkButton, PageHeader, Section, art, cn } from '@platform/ui';
import { myCourses } from '../../server/library';
import { myCertificates } from '../../server/certificates';
import { calendar } from '../../server/events';
import { listNotices } from '../../server/notices';
import { readPublished, summarize } from '../../server/curriculum';
import { progressOutline } from '../../server/learning';
import type { Locale } from '../../server/content';
import type { LibraryItem } from '../../server/views';
import { LearnerFrame } from '../../../../platform/frame/learner';
import { ContinueCard, CourseLibrary, MyCourseCard, libraryFilter, libraryPath, type UpNext } from './library';
import { DateTile, EventTime } from '../parts/time';
import { pageLocale, requireViewer, staticMetadata } from '../lib/server';
import { NoticeList } from './notices-client';

type Props = { params: Promise<{ locale: string }> };

export const dashboardMetadata = ({ params }: Props) => staticMetadata(params, 'dashboard', '/dashboard', false);
export const mineMetadata = ({ params }: Props) => staticMetadata(params, 'mine', '/my-courses', false);
export const certificatesMetadata = ({ params }: Props) => staticMetadata(params, 'certificates', '/certificates', false);
export const notificationsMetadata = ({ params }: Props) => staticMetadata(params, 'notifications', '/notifications', false);

/** Where the learner is in a course: its chapter, the lesson's number and the next three lessons. */
async function upNext(userId: string, course: LibraryItem, locale: Locale): Promise<UpNext> {
  const nextId = course.next.kind === 'lesson' || course.next.kind === 'lessonQuiz' ? course.next.id : null;
  if (!nextId) return { chapter: null, lessons: [] };
  const [tree, rows] = await Promise.all([readPublished(course.id), progressOutline(userId, course.id)]);
  const done = new Set(rows.filter((r) => r.completed).map((r) => r.lessonId));
  const flat = summarize(tree, locale).sections.flatMap((s, si) => s.lessons.map((l) => ({ ...l, chapter: { number: si + 1, title: s.title } })));
  const at = flat.findIndex((l) => l.id === nextId);
  if (at < 0) return { chapter: null, lessons: [] };
  return {
    chapter: flat[at]!.chapter,
    lessons: flat
      .slice(at)
      .filter((l, i) => i === 0 || !done.has(l.id))
      .slice(0, 3)
      .map((l, i) => ({ id: l.id, title: l.title, current: i === 0 })),
  };
}

/**
 * The signed-in home, mostly the learning itself: the course they are in (cover,
 * chapter, progress, the lessons coming up, one way back in), then their other
 * courses, then what is coming up, shown only when there is something.
 */
export async function DashboardPage({ params }: Props) {
  const locale = await pageLocale(params);
  const v = await requireViewer(locale, '/dashboard');
  const t = await getTranslations({ locale, namespace: 'courses' });
  const now = new Date();
  const [courses, events, notices] = await Promise.all([
    myCourses(v.id, locale),
    calendar(v.id, now, new Date(+now + 14 * 86400000), locale),
    listNotices(v.id, locale, 5, 0),
  ]);
  const active = courses
    .filter((c) => !c.completed && c.next.kind !== 'overview')
    .sort((a, b) => (b.lastStudiedAt ?? '').localeCompare(a.lastStudiedAt ?? ''));
  const next = active[0];
  const others = courses
    .filter((c) => c !== next)
    .sort((a, b) => Number(a.completed) - Number(b.completed) || (b.lastStudiedAt ?? '').localeCompare(a.lastStudiedAt ?? ''));
  const event = events[0];
  const news = notices.items.find((n) => !n.read) ?? notices.items[0];
  const firstName = v.name.trim().split(/\s+/)[0] || v.name;
  const finished = courses.filter((c) => c.completed).length;
  return (
    <LearnerFrame locale={locale} path="/dashboard">
      <Container className="flex flex-col gap-8 py-6 sm:gap-10 sm:py-8">
        <PageHeader
          title={t('dashboard.greeting', { name: firstName })}
          meta={
            next && courses.length
              ? [t('dashboard.coursesCount', { count: courses.length }), t('dashboard.completedCount', { count: finished })].join(' · ')
              : undefined
          }
          actions={
            v.role !== 'learner' ? (
              <LinkButton href={`/${locale}/admin/teaching`} variant="secondary">
                {(await getTranslations({ locale, namespace: 'learning' }))('teaching')}
              </LinkButton>
            ) : undefined
          }
        />
        {next ? (
          <ContinueCard course={next} upNext={await upNext(v.id, next, locale)} locale={locale} />
        ) : courses.length ? (
          // Every course finished: say so, and point at what comes next.
          <Card className="flex flex-col items-start gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
            <img src={art.certificate} alt="" aria-hidden className="size-16 shrink-0 object-contain" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="text-lg font-semibold tracking-tight text-fg">{t('dashboard.caughtUp')}</h2>
              <p className="text-base text-fg-2">{t('dashboard.caughtUpText')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <LinkButton variant="secondary" href={`/${locale}/certificates`}>
                <Award aria-hidden />
                {t('certificates.title')}
              </LinkButton>
              <LinkButton variant="primary" href={`/${locale}/courses`} art={art.book}>
                {t('mine.browse')}
              </LinkButton>
            </div>
          </Card>
        ) : (
          <EmptyState
            size="sm"
            art={art.sprout}
            title={t('dashboard.start')}
            description={t('dashboard.startText')}
            action={
              <LinkButton variant="primary" href={`/${locale}/courses`} art={art.book}>
                {t('mine.browse')}
              </LinkButton>
            }
          />
        )}
        {others.length ? (
          <Section
            title={t(next ? 'dashboard.otherCourses' : 'dashboard.myCourses')}
            action={
              <LinkButton variant="ghost" size="sm" href={`/${locale}/my-courses`}>
                {t('dashboard.allCourses')}
                <ArrowRight aria-hidden className="icon-dir" />
              </LinkButton>
            }
          >
            <ul className={cn('grid gap-3 sm:gap-5', others.length > 1 && 'sm:grid-cols-2 lg:grid-cols-4')}>
              {others.slice(0, 4).map((course, i) => (
                <li key={course.id} className={cn('flex min-w-0', i >= 2 && 'max-sm:hidden')}>
                  <MyCourseCard course={course} locale={locale} featured={others.length === 1} />
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
        {event || news ? (
          <Section title={t(event && news ? 'dashboard.updates' : event ? 'dashboard.comingUp' : 'dashboard.newsTitle')}>
            <ul className={cn('grid gap-3 sm:gap-5', event && news && 'lg:grid-cols-2')}>
              {event ? (
                <li className="flex min-w-0 items-center gap-4 rounded-lg border border-line bg-surface p-3 sm:p-4">
                  <DateTile start={event.startsAt} locale={locale} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-xs font-medium text-brand-text">{t('dashboard.liveSession')}</span>
                    <span className="line-clamp-2 text-base font-medium text-fg">{event.title}</span>
                    <EventTime start={event.startsAt} locale={locale} className="text-sm text-fg-3" />
                  </div>
                  <LinkButton variant="secondary" size="sm" href={event.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden />
                    {t('events.join')}
                  </LinkButton>
                </li>
              ) : null}
              {news ? (
                <li className={cn('flex min-w-0 items-center gap-4 rounded-lg border border-line bg-surface p-3 sm:p-4', event && 'max-sm:hidden')}>
                  <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-6">
                    {news.type === 'certificate' ? <Award /> : <Bell />}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-xs font-medium text-brand-text">{t('notifications.types.' + news.type)}</span>
                    <span className="line-clamp-2 text-base font-medium text-fg">
                      {t.has('notifications.summaries.' + news.type) ? t('notifications.summaries.' + news.type, { title: news.title }) : news.title}
                    </span>
                    <EventTime start={news.createdAt} locale={locale} dateOnly className="text-sm text-fg-3" />
                  </div>
                  <LinkButton variant="secondary" size="sm" href={`/${locale}/${news.type === 'certificate' ? 'certificates' : news.type === 'access' ? 'my-courses' : news.type === 'reminder' ? 'events' : 'notifications'}`}>
                    {t('notifications.open')}
                  </LinkButton>
                </li>
              ) : null}
            </ul>
          </Section>
        ) : null}
      </Container>
    </LearnerFrame>
  );
}

/** Every course the learner can take, with progress and where they left off. */
export async function MyCoursesPage({ params, searchParams }: Props & { searchParams: Promise<{ status?: string | string[] }> }) {
  const locale = await pageLocale(params);
  const selected = libraryFilter((await searchParams).status);
  const path = libraryPath(selected);
  const v = await requireViewer(locale, path);
  const t = await getTranslations({ locale, namespace: 'courses' });
  const courses = await myCourses(v.id, locale);
  return (
    <LearnerFrame locale={locale} path={path}>
      <Container className="flex flex-col gap-5 py-6 sm:gap-6 sm:py-8">
        <PageHeader
          title={t('mine.title')}
          actions={
            <LinkButton variant="ghost" size="sm" href={`/${locale}/courses`}>
              {t('mine.browse')}
              <ArrowRight aria-hidden className="icon-dir" />
            </LinkButton>
          }
        />
        {courses.length ? (
          <CourseLibrary courses={courses} locale={locale} selected={selected} />
        ) : (
          <EmptyState
            size="sm"
            art={art.sprout}
            title={t('mine.empty')}
            description={t('mine.emptyText')}
            action={
              <LinkButton variant="primary" href={`/${locale}/courses`} art={art.book}>
                {t('mine.browse')}
              </LinkButton>
            }
          />
        )}
      </Container>
    </LearnerFrame>
  );
}

export async function CertificatesPage({ params }: Props) {
  const locale = await pageLocale(params);
  const v = await requireViewer(locale, '/certificates');
  const [t, sheet] = await Promise.all([
    getTranslations({ locale, namespace: 'courses.certificates' }),
    getTranslations({ locale, namespace: 'courses.verifyPage' }),
  ]);
  const certificates = await myCertificates(v.id);
  const one = certificates.length === 1;
  return (
    <LearnerFrame locale={locale} path="/certificates">
      <Container className="flex flex-col gap-6 py-6 sm:gap-8 sm:py-8">
        <PageHeader title={t('title')} meta={t('lead')} />
        {certificates.length ? (
          // One certificate is a wide row with a larger likeness, not a small card in a corner.
          <ul className={cn('grid gap-5', certificates.length > 1 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'max-w-4xl')}>
            {certificates.map((c) => (
              <li key={c.id} className="flex min-w-0">
                <Card className={cn('w-full overflow-hidden', one && 'sm:flex-row')}>
                  {/* A small likeness of the certificate itself: the paper stays light in both themes. */}
                  <div aria-hidden className={cn('bg-surface-2 p-4 sm:p-5', one && 'sm:w-2/5 sm:max-w-md sm:shrink-0 sm:p-6')}>
                    <div
                      data-theme="light"
                      className="flex aspect-[7/5] min-w-0 flex-col items-center justify-center gap-1 rounded-md border border-brand-soft bg-surface px-4 text-center shadow-card dark:border-transparent dark:bg-surface-2"
                    >
                      <div className="flex max-w-full items-center gap-2 text-xs font-semibold text-brand-text">
                        <span className="h-px w-5 shrink-0 bg-brand" />
                        <bdi className="truncate">{c.school}</bdi>
                        <span className="h-px w-5 shrink-0 bg-brand" />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-fg">{sheet('certificate')}</p>
                      <p dir="auto" className={cn('mt-2 max-w-full truncate text-lg font-semibold tracking-tight text-fg', one && 'sm:text-xl')}>{c.learner}</p>
                      <p dir="auto" className="line-clamp-1 max-w-full text-sm text-fg-2">{c.course}</p>
                      <img src={art.certificate} alt="" className={cn('mt-2 size-8 object-contain', one && 'sm:size-11')} />
                    </div>
                  </div>
                  <div className={cn('flex flex-1 flex-col gap-4 p-5', one && 'sm:justify-center sm:p-8')}>
                    <div className="flex min-w-0 flex-col gap-1">
                      <h2 dir="auto" className={cn('text-md font-semibold text-fg', one && 'sm:text-xl')}>{c.course}</h2>
                      <p className="text-sm text-fg-3">
                        {t('issued')} <EventTime start={c.issuedAt} locale={locale} dateOnly />
                      </p>
                    </div>
                    <div className={cn('mt-auto flex flex-wrap gap-2', one && 'sm:mt-2')}>
                      <LinkButton variant="secondary" size={one ? "md" : "sm"} href={`/api/courses/certificates/${c.id}/pdf`} download>
                        <Download aria-hidden />
                        {t('download')}
                      </LinkButton>
                      <LinkButton variant="ghost" size={one ? "md" : "sm"} href={`/${c.locale}/verify/${c.id}`}>
                        <ExternalLink aria-hidden />
                        {t('verify')}
                      </LinkButton>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <Card className="py-4">
            <EmptyState
              headingLevel={2}
              art={art.certificate}
              title={t('empty')}
              description={t('emptyText')}
              action={
                <LinkButton variant="primary" href={`/${locale}/my-courses`}>
                  {t('toCourses')}
                </LinkButton>
              }
            />
          </Card>
        )}
      </Container>
    </LearnerFrame>
  );
}

export async function NotificationsPage({ params, preferences }: Props & {
  preferences: (props: { locale: Locale; userId: string }) => React.ReactNode;
}) {
  const locale = await pageLocale(params);
  const v = await requireViewer(locale, '/notifications');
  const t = await getTranslations({ locale, namespace: 'courses.notifications' });
  const notices = await listNotices(v.id, locale, 100, 0);
  return (
    <LearnerFrame locale={locale} path="/notifications">
      <Container className="flex flex-col gap-6 py-6 sm:gap-8 sm:py-8">
        <PageHeader title={t('title')} meta={t('lead')} />
        {/* The notifications in a reading column; which ones they get beside them on a computer, under them on a phone. */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
          {notices.items.length ? (
            <NoticeList locale={locale} initial={notices.items} unread={notices.unread} />
          ) : (
            <Card className="py-4">
              <EmptyState headingLevel={2} art={art.email} title={t('empty')} description={t('emptyText')} />
            </Card>
          )}
          <aside className="lg:sticky lg:top-20">{preferences({ locale, userId: v.id })}</aside>
        </div>
      </Container>
    </LearnerFrame>
  );
}
